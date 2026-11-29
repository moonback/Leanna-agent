use serde::Serialize;
use sqlx::Row;
use tauri::State;

use crate::{core::error::AppResult, database::Database};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveExecution {
    pub run_id: String,
    pub agent_id: String,
    pub agent_name: String,
    pub mission: String,
    pub model_id: String,
    pub status: String,
    pub current_step: String,
    pub elapsed_ms: i64,
    pub ai_calls: i64,
    pub iterations: i64,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    pub cost_usd: f64,
    pub started_at: String,
    pub pending_approvals: i64,
    pub tool_calls: i64,
    pub latest_tool: Option<String>,
    pub latest_error: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageAggregate {
    pub group_key: String,
    pub requests: i64,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    pub cost_usd: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorSnapshot {
    pub active: Vec<ActiveExecution>,
    pub pending_approvals: i64,
    pub recent_errors: i64,
}

#[tauri::command]
pub async fn monitor_snapshot(db: State<'_, Database>) -> AppResult<MonitorSnapshot> {
    let rows = sqlx::query(
        "SELECT r.id AS run_id,r.agent_id,a.name AS agent_name,r.mission,r.model_id,r.status,
                r.iterations,r.prompt_tokens,r.completion_tokens,r.cost_usd,r.started_at,
                CASE WHEN r.status='awaiting_approval' THEN 'Approbation en attente' WHEN r.status='paused' THEN 'En pause' ELSE 'Itération ' || r.iterations END AS current_step,
                MAX(0,CAST((julianday(strftime('%Y-%m-%dT%H:%M:%fZ','now'))-julianday(r.started_at))*86400000 AS INTEGER)) AS elapsed_ms,
                (SELECT COUNT(*) FROM agent_messages m WHERE m.run_id=r.id AND m.role='assistant') AS ai_calls,
                (SELECT COUNT(*) FROM approval_requests p WHERE p.run_id=r.id AND p.status='pending') AS pending_approvals,
                (SELECT COUNT(*) FROM tool_executions t WHERE t.run_id=r.id) AS tool_calls,
                (SELECT t.tool_id FROM tool_executions t WHERE t.run_id=r.id ORDER BY t.created_at DESC LIMIT 1) AS latest_tool,
                (SELECT t.error FROM tool_executions t WHERE t.run_id=r.id AND t.error IS NOT NULL ORDER BY t.created_at DESC LIMIT 1) AS latest_error
         FROM agent_runs r JOIN agents a ON a.id=r.agent_id
         WHERE r.status IN ('queued','running','paused','awaiting_approval')
         ORDER BY r.started_at"
    ).fetch_all(&db.pool).await?;
    let active = rows.into_iter().map(|r| ActiveExecution {
        run_id:r.get("run_id"),agent_id:r.get("agent_id"),agent_name:r.get("agent_name"),
        mission:r.get("mission"),model_id:r.get("model_id"),status:r.get("status"),
        current_step:r.get("current_step"),elapsed_ms:r.get("elapsed_ms"),ai_calls:r.get("ai_calls"),
        iterations:r.get("iterations"),prompt_tokens:r.get("prompt_tokens"),
        completion_tokens:r.get("completion_tokens"),cost_usd:r.get("cost_usd"),
        started_at:r.get("started_at"),pending_approvals:r.get("pending_approvals"),
        tool_calls:r.get("tool_calls"),latest_tool:r.get("latest_tool"),latest_error:r.get("latest_error"),
    }).collect();
    let pending_approvals = sqlx::query_scalar("SELECT COUNT(*) FROM approval_requests WHERE status='pending'")
        .fetch_one(&db.pool).await?;
    let recent_errors = sqlx::query_scalar(
        "SELECT COUNT(*) FROM audit_logs WHERE outcome='failure' AND ts>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-24 hours')"
    ).fetch_one(&db.pool).await?;
    Ok(MonitorSnapshot { active, pending_approvals, recent_errors })
}

#[tauri::command]
pub async fn monitor_usage(
    from_date: Option<String>,
    to_date: Option<String>,
    group_by: Option<String>,
    db: State<'_, Database>,
) -> AppResult<Vec<UsageAggregate>> {
    let group = group_by.as_deref().unwrap_or("agent");
    if !["agent", "model", "day"].contains(&group) {
        return Err(crate::core::error::AppError::Validation("Regroupement statistique invalide.".into()));
    }
    let sql = match group {
        "model" => "SELECT model_id AS group_key,COUNT(*) AS requests,COALESCE(SUM(prompt_tokens),0) AS prompt_tokens,COALESCE(SUM(completion_tokens),0) AS completion_tokens,COALESCE(SUM(cost_usd),0.0) AS cost_usd FROM usage_records WHERE (? IS NULL OR created_at>=?) AND (? IS NULL OR created_at<=?) GROUP BY model_id ORDER BY cost_usd DESC",
        "day" => "SELECT substr(created_at,1,10) AS group_key,COUNT(*) AS requests,COALESCE(SUM(prompt_tokens),0) AS prompt_tokens,COALESCE(SUM(completion_tokens),0) AS completion_tokens,COALESCE(SUM(cost_usd),0.0) AS cost_usd FROM usage_records WHERE (? IS NULL OR created_at>=?) AND (? IS NULL OR created_at<=?) GROUP BY substr(created_at,1,10) ORDER BY group_key DESC",
        _ => "SELECT COALESCE(a.name,u.agent_id,'Inconnu') AS group_key,COUNT(*) AS requests,COALESCE(SUM(u.prompt_tokens),0) AS prompt_tokens,COALESCE(SUM(u.completion_tokens),0) AS completion_tokens,COALESCE(SUM(u.cost_usd),0.0) AS cost_usd FROM usage_records u LEFT JOIN agents a ON a.id=u.agent_id WHERE (? IS NULL OR u.created_at>=?) AND (? IS NULL OR u.created_at<=?) GROUP BY u.agent_id,a.name ORDER BY cost_usd DESC",
    };
    let rows = sqlx::query(sql).bind(&from_date).bind(&from_date).bind(&to_date).bind(&to_date).fetch_all(&db.pool).await?;
    Ok(rows.into_iter().map(|r| UsageAggregate {
        group_key:r.get("group_key"),requests:r.get("requests"),prompt_tokens:r.get("prompt_tokens"),
        completion_tokens:r.get("completion_tokens"),cost_usd:r.get("cost_usd"),
    }).collect())
}
