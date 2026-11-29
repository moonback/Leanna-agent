use std::{collections::BTreeMap, path::PathBuf, time::{SystemTime, UNIX_EPOCH}};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::State;

use crate::{core::error::{AppError, AppResult}, database::Database};

const SETTING_KEYS: &[&str] = &[
    "appearance.theme", "general.language", "notifications.enabled",
    "network.policy", "permissions.defaults",
];

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    pub file_name: String,
    pub size_bytes: u64,
    pub created_at_unix: u64,
}

fn backup_dir(db: &Database) -> AppResult<PathBuf> {
    let parent = db.path.parent().ok_or_else(|| AppError::Validation("Répertoire de base indisponible.".into()))?;
    Ok(parent.join("backups"))
}

#[tauri::command]
pub async fn settings_get(db: State<'_, Database>) -> AppResult<BTreeMap<String, Value>> {
    let rows = sqlx::query_as::<_, (String, String)>("SELECT key,value FROM application_settings")
        .fetch_all(&db.pool).await?;
    let mut values = BTreeMap::new();
    for (key, raw) in rows {
        if let Ok(value) = serde_json::from_str::<Value>(&raw) {
            values.insert(key, value);
        }
    }
    Ok(values)
}

#[tauri::command]
pub async fn settings_set(key: String, value: Value, db: State<'_, Database>) -> AppResult<()> {
    if !SETTING_KEYS.contains(&key.as_str()) {
        return Err(AppError::Validation("Paramètre inconnu.".into()));
    }
    let valid = match key.as_str() {
        "appearance.theme" => value.as_str().is_some_and(|v| ["dark", "light"].contains(&v)),
        "general.language" => value.as_str().is_some_and(|v| ["fr", "en"].contains(&v)),
        "notifications.enabled" => value.is_boolean(),
        "network.policy" => value.as_str().is_some_and(|v| ["allowlist", "disabled"].contains(&v)),
        "permissions.defaults" => {
            value.get("fsRead").and_then(Value::as_bool).is_some()
                && value.get("fsWrite").and_then(Value::as_bool).is_some()
                && value.get("fsDelete").and_then(Value::as_bool).is_some()
                && value.get("networkEnabled").and_then(Value::as_bool).is_some()
                && value.get("approvalMode").and_then(Value::as_str)
                    .is_some_and(|v| ["manual", "auto", "deny"].contains(&v))
        }
        _ => false,
    };
    if !valid {
        return Err(AppError::Validation("Valeur de paramètre invalide.".into()));
    }
    let raw = serde_json::to_string(&value).map_err(|_| AppError::Validation("Valeur JSON invalide.".into()))?;
    sqlx::query(
        "INSERT INTO application_settings(key,value) VALUES(?,?)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')"
    ).bind(key).bind(raw).execute(&db.pool).await?;
    Ok(())
}

#[tauri::command]
pub async fn database_backup_create(db: State<'_, Database>) -> AppResult<BackupInfo> {
    let dir = backup_dir(&db)?;
    std::fs::create_dir_all(&dir)?;
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
    let name = format!("leanna-{stamp}-{}.db", uuid::Uuid::new_v4());
    let destination = dir.join(&name);
    let path = destination.to_string_lossy().to_string();
    sqlx::query("VACUUM INTO ?").bind(path).execute(&db.pool).await?;
    let metadata = std::fs::metadata(&destination)?;
    Ok(BackupInfo { file_name:name, size_bytes:metadata.len(), created_at_unix:stamp })
}

#[tauri::command]
pub async fn database_backup_list(db: State<'_, Database>) -> AppResult<Vec<BackupInfo>> {
    let dir = backup_dir(&db)?;
    if !dir.exists() { return Ok(Vec::new()); }
    let mut items = Vec::new();
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        if path.extension().and_then(|v|v.to_str()) != Some("db") { continue; }
        let name = match path.file_name().and_then(|v|v.to_str()) { Some(v) => v.to_string(), None => continue };
        if !name.starts_with("leanna-") { continue; }
        let metadata = entry.metadata()?;
        let created_at_unix = metadata.modified().ok()
            .and_then(|v|v.duration_since(UNIX_EPOCH).ok()).map(|v|v.as_secs()).unwrap_or(0);
        items.push(BackupInfo { file_name:name, size_bytes:metadata.len(), created_at_unix });
    }
    items.sort_by(|a,b|b.created_at_unix.cmp(&a.created_at_unix));
    Ok(items)
}
