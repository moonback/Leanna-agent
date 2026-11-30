use std::path::{Path, PathBuf};
use std::time::Duration;

use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePool, SqlitePoolOptions};

use crate::core::error::AppResult;

pub const DB_FILE_NAME: &str = "leanna.db";

/// Shared database handle managed by Tauri state.
pub struct Database {
    pub pool: SqlitePool,
    pub path: PathBuf,
}

pub fn connect_options(path: &Path) -> SqliteConnectOptions {
    SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        // Must be set per connection: a PRAGMA inside a migration transaction is a no-op.
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal)
        .busy_timeout(Duration::from_secs(5))
}

/// Opens (or creates) the database at `path` and applies pending migrations.
pub async fn init(path: PathBuf) -> AppResult<Database> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(connect_options(&path))
        .await?;
    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(Database { pool, path })
}

/// Opens the application database and applies all process-restart recovery steps.
pub async fn initialize_for_startup(path: PathBuf) -> AppResult<Database> {
    let db = init(path).await?;
    sqlx::query("UPDATE scheduled_missions SET status='scheduled', started_at=NULL WHERE status='running'")
        .execute(&db.pool)
        .await?;
    recover_interrupted_runs(&db.pool).await?;
    sqlx::query("UPDATE orchestration_tasks SET status='failed',error='Application fermée pendant l''exécution.',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE status='running'").execute(&db.pool).await?;
    sqlx::query("UPDATE orchestration_runs SET status='failed',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE status='running'").execute(&db.pool).await?;
    Ok(db)
}

/// Mark agent runs left active or paused by a previous process as interrupted on startup.
pub async fn recover_interrupted_runs(pool: &SqlitePool) -> AppResult<u64> {
    let mut tx = pool.begin().await?;
    let result = sqlx::query("UPDATE agent_runs SET status='failed', error='Application fermée pendant l''exécution.', finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE status IN ('running','paused')")
        .execute(&mut *tx).await?;
    sqlx::query("UPDATE agents SET status='idle', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE status='running'")
        .execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(result.rows_affected())
}
/// Latest applied migration version, if any.
pub async fn schema_version(pool: &SqlitePool) -> AppResult<Option<i64>> {
    let v: Option<i64> =
        sqlx::query_scalar("SELECT MAX(version) FROM _sqlx_migrations WHERE success = 1")
            .fetch_one(pool)
            .await?;
    Ok(v)
}

#[cfg(test)]
mod tests {
    use super::*;

    const TABLES: [&str; 20] = [
        "agents",
        "agent_permissions",
        "agent_tools",
        "agent_runs",
        "agent_messages",
        "tool_executions",
        "tool_registry",
        "approval_requests",
        "audit_logs",
        "model_preferences",
        "usage_records",
        "memory_entries",
        "application_settings",
        "agent_teams",
        "agent_team_members",
        "scheduled_missions",
        "orchestration_runs",
        "orchestration_tasks",
        "orchestration_dependencies",
        "orchestration_plan_revisions",
    ];

    async fn temp_db() -> (tempfile::TempDir, Database) {
        let dir = tempfile::tempdir().unwrap();
        let db = init(dir.path().join(DB_FILE_NAME)).await.unwrap();
        (dir, db)
    }

    async fn exec(db: &Database, sql: &str) -> Result<(), sqlx::Error> {
        sqlx::query(sql).execute(&db.pool).await.map(|_| ())
    }

    #[tokio::test]
    async fn migrations_create_all_tables() {
        let (_dir, db) = temp_db().await;
        for t in TABLES {
            let n: i64 = sqlx::query_scalar(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?",
            )
            .bind(t)
            .fetch_one(&db.pool)
            .await
            .unwrap();
            assert_eq!(n, 1, "missing table {t}");
        }
        assert_eq!(schema_version(&db.pool).await.unwrap(), Some(11));
        let tools: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM tool_registry")
            .fetch_one(&db.pool).await.unwrap();
        assert_eq!(tools, 8);
    }

    #[tokio::test]
    async fn foreign_keys_are_enforced() {
        let (_dir, db) = temp_db().await;
        let err = exec(&db, "INSERT INTO agent_permissions (agent_id) VALUES ('ghost')")
            .await
            .unwrap_err();
        assert!(err.to_string().contains("FOREIGN KEY"), "{err}");
    }

    #[tokio::test]
    async fn deleting_agent_cascades() {
        let (_dir, db) = temp_db().await;
        exec(&db, "INSERT INTO agents (id, name, model_id) VALUES ('a1', 'A', 'm')").await.unwrap();
        exec(&db, "INSERT INTO agent_permissions (agent_id) VALUES ('a1')").await.unwrap();
        exec(&db, "INSERT INTO agent_runs (id, agent_id, mission, model_id) VALUES ('r1', 'a1', 'x', 'm')")
            .await
            .unwrap();
        exec(&db, "DELETE FROM agents WHERE id='a1'").await.unwrap();
        for t in ["agent_permissions", "agent_runs"] {
            let n: i64 = sqlx::query_scalar(&format!("SELECT COUNT(*) FROM {t}"))
                .fetch_one(&db.pool)
                .await
                .unwrap();
            assert_eq!(n, 0, "{t} not cascaded");
        }
    }

    #[tokio::test]
    async fn check_constraints_reject_bad_values() {
        let (_dir, db) = temp_db().await;
        assert!(exec(&db, "INSERT INTO agents (id, name, model_id, status) VALUES ('a', 'A', 'm', 'zombie')")
            .await
            .is_err());
        assert!(exec(&db, "INSERT INTO agents (id, name, model_id, temperature) VALUES ('b', 'B', 'm', 9)")
            .await
            .is_err());
        assert!(exec(&db, "INSERT INTO agents (id, name, model_id) VALUES ('c', '   ', 'm')")
            .await
            .is_err());
    }

    #[tokio::test]
    async fn only_one_default_model() {
        let (_dir, db) = temp_db().await;
        exec(&db, "INSERT INTO model_preferences (model_id, is_default) VALUES ('m1', 1)").await.unwrap();
        assert!(exec(&db, "INSERT INTO model_preferences (model_id, is_default) VALUES ('m2', 1)")
            .await
            .is_err());
    }


    #[tokio::test]
    async fn deleting_team_or_agent_cascades_team_members() {
        let (_dir, db) = temp_db().await;
        exec(&db, "INSERT INTO agents (id, name, model_id) VALUES ('a1', 'A', 'm')").await.unwrap();
        exec(&db, "INSERT INTO agent_teams (id, name, objective) VALUES ('t1', 'Team', 'Shared goal')").await.unwrap();
        exec(&db, "INSERT INTO agent_team_members (team_id, agent_id, role) VALUES ('t1', 'a1', 'Reviewer')").await.unwrap();
        exec(&db, "DELETE FROM agents WHERE id='a1'").await.unwrap();
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM agent_team_members WHERE team_id='t1'")
            .fetch_one(&db.pool).await.unwrap();
        assert_eq!(count, 0);
        exec(&db, "INSERT INTO agents (id, name, model_id) VALUES ('a2', 'B', 'm')").await.unwrap();
        exec(&db, "INSERT INTO agent_team_members (team_id, agent_id, role) VALUES ('t1', 'a2', 'Developer')").await.unwrap();
        exec(&db, "DELETE FROM agent_teams WHERE id='t1'").await.unwrap();
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM agent_team_members WHERE agent_id='a2'")
            .fetch_one(&db.pool).await.unwrap();
        assert_eq!(count, 0);
    }

    #[tokio::test]
    async fn recovery_marks_runs_interrupted_by_application_shutdown() {
        let (_dir, db) = temp_db().await;
        exec(&db, "INSERT INTO agents (id, name, model_id, status) VALUES ('a1', 'A', 'm', 'running')").await.unwrap();
        exec(&db, "INSERT INTO agent_runs (id, agent_id, mission, model_id, status) VALUES ('r1', 'a1', 'mission', 'm', 'running')").await.unwrap();
        exec(&db, "INSERT INTO agent_runs (id, agent_id, mission, model_id, status) VALUES ('r2', 'a1', 'mission terminée', 'm', 'completed')").await.unwrap();
        exec(&db, "INSERT INTO agent_runs (id, agent_id, mission, model_id, status) VALUES ('r3', 'a1', 'mission en pause', 'm', 'paused')").await.unwrap();
        assert_eq!(recover_interrupted_runs(&db.pool).await.unwrap(), 2);
        let run: (String, Option<String>, Option<String>) = sqlx::query_as("SELECT status, error, finished_at FROM agent_runs WHERE id='r1'").fetch_one(&db.pool).await.unwrap();
        assert_eq!(run.0, "failed");
        assert!(run.1.unwrap().contains("Application fermée"));
        assert!(run.2.is_some());
        let agent_status: String = sqlx::query_scalar("SELECT status FROM agents WHERE id='a1'").fetch_one(&db.pool).await.unwrap();
        assert_eq!(agent_status, "idle");
        assert_eq!(recover_interrupted_runs(&db.pool).await.unwrap(), 0);
        let completed_status: String = sqlx::query_scalar("SELECT status FROM agent_runs WHERE id='r2'").fetch_one(&db.pool).await.unwrap();
        assert_eq!(completed_status, "completed");
        let paused_status: String = sqlx::query_scalar("SELECT status FROM agent_runs WHERE id='r3'").fetch_one(&db.pool).await.unwrap();
        assert_eq!(paused_status, "failed");
    }
    #[tokio::test]
    async fn reopening_recovers_runs_interrupted_by_process_exit() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(DB_FILE_NAME);
        let db = init(path.clone()).await.unwrap();
        exec(&db, "INSERT INTO agents (id, name, model_id, status) VALUES ('restart-agent', 'Restart agent', 'm', 'running')").await.unwrap();
        exec(&db, "INSERT INTO agent_runs (id, agent_id, mission, model_id, status) VALUES ('restart-run', 'restart-agent', 'mission interrompue', 'm', 'running')").await.unwrap();

        // Closing and reopening the same SQLite file simulates a process restart.
        db.pool.close().await;
        let db = init(path).await.unwrap();
        assert_eq!(schema_version(&db.pool).await.unwrap(), Some(11));
        assert_eq!(recover_interrupted_runs(&db.pool).await.unwrap(), 1);

        let run: (String, Option<String>, Option<String>) = sqlx::query_as(
            "SELECT status, error, finished_at FROM agent_runs WHERE id='restart-run'",
        ).fetch_one(&db.pool).await.unwrap();
        assert_eq!(run.0, "failed");
        assert!(run.1.unwrap().contains("Application fermée"));
        assert!(run.2.is_some());

        let agent_status: String = sqlx::query_scalar(
            "SELECT status FROM agents WHERE id='restart-agent'",
        ).fetch_one(&db.pool).await.unwrap();
        assert_eq!(agent_status, "idle");
        assert_eq!(recover_interrupted_runs(&db.pool).await.unwrap(), 0);
    }
    #[tokio::test]
    async fn startup_initialization_recovers_all_interrupted_database_state() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(DB_FILE_NAME);
        let db = init(path.clone()).await.unwrap();

        exec(&db, "INSERT INTO agents (id, name, model_id, status) VALUES ('startup-agent', 'Startup agent', 'm', 'running')").await.unwrap();
        exec(&db, "INSERT INTO agent_runs (id, agent_id, mission, model_id, status) VALUES ('startup-run', 'startup-agent', 'interrupted mission', 'm', 'running')").await.unwrap();
        exec(&db, "INSERT INTO scheduled_missions (id, agent_id, mission, scheduled_at, status, started_at) VALUES ('startup-schedule', 'startup-agent', 'scheduled mission', '2099-01-01T00:00:00Z', 'running', '2026-01-01T00:00:00Z')").await.unwrap();

        // Simulate process exit: only the persistent SQLite file survives.
        db.pool.close().await;

        let db = initialize_for_startup(path).await.unwrap();

        let run: (String, Option<String>, Option<String>) = sqlx::query_as(
            "SELECT status, error, finished_at FROM agent_runs WHERE id='startup-run'",
        ).fetch_one(&db.pool).await.unwrap();
        assert_eq!(run.0, "failed");
        assert!(run.1.unwrap().contains("Application fermée"));
        assert!(run.2.is_some());

        let agent_status: String = sqlx::query_scalar(
            "SELECT status FROM agents WHERE id='startup-agent'",
        ).fetch_one(&db.pool).await.unwrap();
        assert_eq!(agent_status, "idle");

        let scheduled: (String, Option<String>) = sqlx::query_as(
            "SELECT status, started_at FROM scheduled_missions WHERE id='startup-schedule'",
        ).fetch_one(&db.pool).await.unwrap();
        assert_eq!(scheduled.0, "scheduled");
        assert_eq!(scheduled.1, None);

        // Startup recovery is idempotent.
        db.pool.close().await;
        let db = initialize_for_startup(dir.path().join(DB_FILE_NAME)).await.unwrap();
        let status: String = sqlx::query_scalar(
            "SELECT status FROM agent_runs WHERE id='startup-run'",
        ).fetch_one(&db.pool).await.unwrap();
        assert_eq!(status, "failed");
    }


}
