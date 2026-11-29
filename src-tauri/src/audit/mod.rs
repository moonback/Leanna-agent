//! Persistent audit trail. Callers must never put secrets in `metadata`.

use serde_json::Value;
use sqlx::SqlitePool;

use crate::core::error::AppResult;

#[derive(Debug, Clone, Copy)]
pub enum Outcome {
    Success,
    Failure,
    Denied,
    Info,
}

impl Outcome {
    fn as_str(self) -> &'static str {
        match self {
            Outcome::Success => "success",
            Outcome::Failure => "failure",
            Outcome::Denied => "denied",
            Outcome::Info => "info",
        }
    }
}

pub async fn record(
    pool: &SqlitePool,
    event_type: &str,
    outcome: Outcome,
    agent_id: Option<&str>,
    metadata: Value,
) -> AppResult<()> {
    record_with_risk(pool,event_type,outcome,agent_id,None,metadata).await
}

pub async fn record_with_risk(
    pool: &SqlitePool,
    event_type: &str,
    outcome: Outcome,
    agent_id: Option<&str>,
    risk_level: Option<&str>,
    metadata: Value,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO audit_logs (id, agent_id, event_type, outcome, risk_level, metadata) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(uuid::Uuid::new_v4().to_string())
    .bind(agent_id)
    .bind(event_type)
    .bind(outcome.as_str())
    .bind(risk_level)
    .bind(metadata.to_string())
    .execute(pool)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn records_an_event() {
        let dir = tempfile::tempdir().unwrap();
        let db = crate::database::init(dir.path().join("t.db")).await.unwrap();
        record(&db.pool, "config.changed", Outcome::Success, None, serde_json::json!({"k": 1}))
            .await
            .unwrap();
        let (event, outcome, meta): (String, String, String) =
            sqlx::query_as("SELECT event_type, outcome, metadata FROM audit_logs")
                .fetch_one(&db.pool)
                .await
                .unwrap();
        assert_eq!((event.as_str(), outcome.as_str(), meta.as_str()), ("config.changed", "success", "{\"k\":1}"));
    }
}
