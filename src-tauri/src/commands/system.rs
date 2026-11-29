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
    /// Local Windows account name, for the sidebar profile. Never sent anywhere.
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

/// Aggregated AI consumption from `usage_records` (dashboard).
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

/// Real runtime status shown in the sidebar footer and Settings > About.
#[tauri::command]
pub async fn get_system_status(
    app: tauri::AppHandle,
    db: State<'_, Database>,
) -> AppResult<SystemStatus> {
    // Main file + WAL sidecar, so the size matches what is actually on disk.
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
