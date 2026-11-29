use std::path::Path;

use serde::Serialize;
use tauri::State;

use crate::core::error::AppResult;
use crate::database::{self, Database};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemStatus {
    pub app_version: String,
    pub database_path: String,
    pub database_size_bytes: u64,
    pub schema_version: Option<i64>,
    pub agent_count: i64,
    pub username: Option<String>,
    pub os: &'static str,
    pub arch: &'static str,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct UsageSummary {
    pub requests: i64,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    /// Sum of known costs; requests with an unknown cost are excluded.
    pub cost_usd: f64,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct RecentRun {
    pub id: String,
    pub agent_id: String,
    pub agent_name: String,
    pub mission: String,
    pub model_id: String,
    pub status: String,
    pub iterations: i64,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    pub cost_usd: f64,
    pub started_at: String,
    pub finished_at: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSummary {
    pub active_agents: i64,
    pub completed_runs: i64,
    pub failed_runs: i64,
    pub running_runs: i64,
    pub total_execution_ms: i64,
    pub recent_runs: Vec<RecentRun>,
}

#[tauri::command]
pub async fn get_dashboard_summary(db: State<'_, Database>) -> AppResult<DashboardSummary> {
    let (active_agents, completed_runs, failed_runs, running_runs, total_execution_ms) =
        sqlx::query_as::<_, (i64, i64, i64, i64, i64)>(
            "SELECT
                (SELECT COUNT(*) FROM agents WHERE status = 'running'),
                (SELECT COUNT(*) FROM agent_runs WHERE status = 'completed'),
                (SELECT COUNT(*) FROM agent_runs WHERE status = 'failed'),
                (SELECT COUNT(*) FROM agent_runs WHERE status = 'running'),
                COALESCE((
                    SELECT SUM(
                        MAX(0, CAST((julianday(COALESCE(finished_at, strftime('%Y-%m-%dT%H:%M:%fZ','now'))) - julianday(started_at)) * 86400000 AS INTEGER))
                    FROM agent_runs
                ), 0)",
        )
        .fetch_one(&db.pool)
        .await?;

    let recent_runs = sqlx::query_as::<_, RecentRun>(
        "SELECT r.id, r.agent_id, a.name AS agent_name, r.mission, r.model_id,
                r.status, r.iterations, r.prompt_tokens, r.completion_tokens,
                r.cost_usd, r.started_at, r.finished_at
         FROM agent_runs r
         JOIN agents a ON a.id = r.agent_id
         ORDER BY r.started_at DESC
         LIMIT 8",
    )
    .fetch_all(&db.pool)
    .await?;

    Ok(DashboardSummary {
        active_agents,
        completed_runs,
        failed_runs,
        running_runs,
        total_execution_ms,
        recent_runs,
    })
}

/// Aggregated AI consumption from `usage_records`.
#[tauri::command]
pub async fn get_usage_summary(db: State<'_, Database>) -> AppResult<UsageSummary> {
    Ok(sqlx::query_as(
        "SELECT COUNT(*) AS requests,
                COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
                COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
                COALESCE(SUM(cost_usd), 0.0) AS cost_usd
         FROM usage_records",
    )
    .fetch_one(&db.pool)
    .await?)
}

fn file_size(p: &Path) -> u64 {
    std::fs::metadata(p).map(|m| m.len()).unwrap_or(0)
}

#[tauri::command]
pub async fn get_system_status(
    app: tauri::AppHandle,
    db: State<'_, Database>,
) -> AppResult<SystemStatus> {
    let mut wal = db.path.clone().into_os_string();
    wal.push("-wal");
    let agent_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM agents")
        .fetch_one(&db.pool)
        .await?;
    Ok(SystemStatus {
        app_version: app.package_info().version.to_string(),
        database_path: db.path.display().to_string(),
        database_size_bytes: file_size(&db.path) + file_size(Path::new(&wal)),
        schema_version: database::schema_version(&db.pool).await?,
        agent_count,
        username: std::env::var("USERNAME").ok(),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    })
}
