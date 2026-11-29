use std::{collections::BTreeMap, path::PathBuf, time::{SystemTime, UNIX_EPOCH}};
use serde::Serialize;
use serde_json::{json, Value};
use chrono::{Duration, Utc};
use crate::security::secrets::{self, GEMINI_API_KEY};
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

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiLiveStatus {
    pub configured: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiLiveToken {
    pub token: String,
    pub expires_at: String,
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
pub async fn gemini_live_status() -> AppResult<GeminiLiveStatus> {
    Ok(GeminiLiveStatus { configured: secrets::get(GEMINI_API_KEY)?.is_some() })
}

#[tauri::command]
pub async fn gemini_live_save_api_key(api_key: String) -> AppResult<GeminiLiveStatus> {
    let key = api_key.trim();
    if key.is_empty() {
        secrets::delete(GEMINI_API_KEY)?;
    } else {
        if key.len() < 20 || key.len() > 512 || key.chars().any(char::is_whitespace) {
            return Err(AppError::Validation("Clé Gemini invalide.".into()));
        }
        secrets::set(GEMINI_API_KEY, key)?;
    }
    Ok(GeminiLiveStatus { configured: !key.is_empty() })
}

/// Issues a short-lived, single-use token. The long-lived API key never reaches the UI.
#[tauri::command]
pub async fn gemini_live_create_token() -> AppResult<GeminiLiveToken> {
    let api_key = secrets::get(GEMINI_API_KEY)?
        .ok_or_else(|| AppError::NotConfigured("Configurez une clé Gemini dans les paramètres.".into()))?;
    let now = Utc::now();
    let expires = now + Duration::minutes(30);
    let new_session_expires = now + Duration::minutes(1);
    let payload = json!({
        "uses": 1,
        "expireTime": expires.to_rfc3339(),
        "newSessionExpireTime": new_session_expires.to_rfc3339(),
        "liveConnectConstraints": {
            "model": "models/gemini-3.8-live",
            "config": {
                "generationConfig": { "responseModalities": ["AUDIO"] }
            }
        }
    });
    let endpoint = "https://generativelanguage.googleapis.com/v1beta/auth_tokens";
    eprintln!(
        "[Gemini Live] Création du jeton éphémère : endpoint={}, model=models/gemini-3.8-live, uses=1",
        endpoint
    );

    let response = match reqwest::Client::new()
        .post(endpoint)
        .header("x-goog-api-key", api_key.as_str())
        .json(&payload)
        .send()
        .await
    {
        Ok(response) => response,
        Err(error) => {
            eprintln!(
                "[Gemini Live] Échec de la requête HTTP : {error}; is_timeout={}, is_connect={}, is_request={}",
                error.is_timeout(),
                error.is_connect(),
                error.is_request()
            );
            return Err(AppError::Validation(format!(
                "Connexion au service Gemini impossible : {error}"
            )));
        }
    };

    let status = response.status();
    let response_text = response.text().await.map_err(|error| {
        eprintln!("[Gemini Live] Impossible de lire la réponse HTTP : {error}");
        AppError::Validation(format!("Impossible de lire la réponse Gemini : {error}"))
    })?;

    eprintln!("[Gemini Live] Réponse HTTP reçue : status={}", status.as_u16());
    if !status.is_success() {
        // Google renvoie ici le détail utile (code, message et raison). Ne jamais journaliser la clé API.
        let diagnostic = if response_text.chars().count() > 4000 {
            format!("{}…[tronqué]", response_text.chars().take(4000).collect::<String>())
        } else {
            response_text.clone()
        };
        eprintln!("[Gemini Live] Détail de l'erreur Google : {diagnostic}");
        return Err(AppError::Validation(format!(
            "Gemini a refusé la création de session (HTTP {}). Détail : {}",
            status.as_u16(),
            diagnostic
        )));
    }

    let body: Value = serde_json::from_str(&response_text).map_err(|error| {
        eprintln!("[Gemini Live] JSON de réponse invalide : {error}");
        AppError::Validation(format!("Réponse JSON Gemini invalide : {error}"))
    })?;
    eprintln!("[Gemini Live] Réponse de création du jeton analysée avec succès.");
    let token = body.get("name").and_then(Value::as_str)
        .filter(|value| value.starts_with("auth_tokens/") || value.starts_with("authTokens/"))
        .ok_or_else(|| AppError::Validation("Gemini n'a pas retourné de jeton de session.".into()))?;
    Ok(GeminiLiveToken { token: token.to_string(), expires_at: expires.to_rfc3339() })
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
