use serde::{Deserialize, Serialize};
use sqlx::Row;
use tauri::State;

use crate::{core::error::{AppError, AppResult}, database::Database};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryEntry {
    pub id: String,
    pub agent_id: String,
    pub kind: String,
    pub key: Option<String>,
    pub content: String,
    pub run_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryInput {
    pub kind: String,
    pub key: Option<String>,
    pub content: String,
    pub run_id: Option<String>,
}

fn validate(input: &MemoryInput) -> AppResult<()> {
    if !["conversation", "mission", "persistent", "structured"].contains(&input.kind.as_str()) {
        return Err(AppError::Validation("Type de mémoire invalide.".into()));
    }
    if input.content.trim().is_empty() || input.content.len() > 100_000 {
        return Err(AppError::Validation("Le contenu doit contenir entre 1 et 100 000 octets.".into()));
    }
    if input.key.as_ref().is_some_and(|k| k.trim().is_empty() || k.len() > 200) {
        return Err(AppError::Validation("La clé doit contenir entre 1 et 200 caractères.".into()));
    }
    if input.kind == "structured" {
        if input.key.is_none() || serde_json::from_str::<serde_json::Value>(&input.content).is_err() {
            return Err(AppError::Validation("Une mémoire structurée exige une clé et un contenu JSON valide.".into()));
        }
    }
    Ok(())
}

fn from_row(row: sqlx::sqlite::SqliteRow) -> MemoryEntry {
    MemoryEntry {
        id: row.get("id"),
        agent_id: row.get("agent_id"),
        kind: row.get("kind"),
        key: row.get("key"),
        content: row.get("content"),
        run_id: row.get("run_id"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

#[tauri::command]
pub async fn memory_list(
    agent_id: String,
    kind: Option<String>,
    limit: Option<i64>,
    db: State<'_, Database>,
) -> AppResult<Vec<MemoryEntry>> {
    if let Some(k) = kind.as_deref() {
        if !["conversation", "mission", "persistent", "structured"].contains(&k) {
            return Err(AppError::Validation("Type de mémoire invalide.".into()));
        }
    }
    let rows = sqlx::query(
        "SELECT id,agent_id,kind,key,content,run_id,created_at,updated_at
         FROM memory_entries WHERE agent_id=? AND (? IS NULL OR kind=?)
         ORDER BY updated_at DESC LIMIT ?"
    )
    .bind(&agent_id).bind(&kind).bind(&kind)
    .bind(limit.unwrap_or(200).clamp(1, 1000))
    .fetch_all(&db.pool).await?;
    Ok(rows.into_iter().map(from_row).collect())
}

#[tauri::command]
pub async fn memory_search(
    agent_id: String,
    query: String,
    kind: Option<String>,
    limit: Option<i64>,
    db: State<'_, Database>,
) -> AppResult<Vec<MemoryEntry>> {
    let needle = query.trim();
    if needle.is_empty() || needle.len() > 500 {
        return Err(AppError::Validation("La recherche doit contenir entre 1 et 500 caractères.".into()));
    }
    if let Some(k) = kind.as_deref() {
        if !["conversation", "mission", "persistent", "structured"].contains(&k) {
            return Err(AppError::Validation("Type de mémoire invalide.".into()));
        }
    }
    let rows = sqlx::query(
        "SELECT id,agent_id,kind,key,content,run_id,created_at,updated_at
         FROM memory_entries WHERE agent_id=? AND (? IS NULL OR kind=?)
           AND (instr(lower(content), ?) > 0 OR instr(lower(COALESCE(key,'')), ?) > 0)
         ORDER BY updated_at DESC LIMIT ?"
    )
    .bind(&agent_id).bind(&kind).bind(&kind).bind(needle.to_lowercase()).bind(needle.to_lowercase())
    .bind(limit.unwrap_or(100).clamp(1, 500))
    .fetch_all(&db.pool).await?;
    Ok(rows.into_iter().map(from_row).collect())
}

#[tauri::command]
pub async fn memory_create(
    agent_id: String,
    input: MemoryInput,
    db: State<'_, Database>,
) -> AppResult<MemoryEntry> {
    validate(&input)?;
    if let Some(run_id) = input.run_id.as_deref() {
        let belongs: Option<i64> = sqlx::query_scalar("SELECT 1 FROM agent_runs WHERE id=? AND agent_id=?")
            .bind(run_id).bind(&agent_id).fetch_optional(&db.pool).await?;
        if belongs.is_none() {
            return Err(AppError::Validation("La mission n'appartient pas à cet agent.".into()));
        }
    }
    let id = uuid::Uuid::new_v4().to_string();
    sqlx::query("INSERT INTO memory_entries(id,agent_id,kind,key,content,run_id) VALUES(?,?,?,?,?,?)")
        .bind(&id).bind(&agent_id).bind(&input.kind).bind(&input.key).bind(input.content.trim()).bind(&input.run_id)
        .execute(&db.pool).await?;
    let row = sqlx::query("SELECT id,agent_id,kind,key,content,run_id,created_at,updated_at FROM memory_entries WHERE id=? AND agent_id=?")
        .bind(id).bind(agent_id).fetch_one(&db.pool).await?;
    Ok(from_row(row))
}

#[tauri::command]
pub async fn memory_update(
    agent_id: String,
    memory_id: String,
    input: MemoryInput,
    db: State<'_, Database>,
) -> AppResult<MemoryEntry> {
    validate(&input)?;
    if let Some(run_id) = input.run_id.as_deref() {
        let belongs: Option<i64> = sqlx::query_scalar("SELECT 1 FROM agent_runs WHERE id=? AND agent_id=?")
            .bind(run_id).bind(&agent_id).fetch_optional(&db.pool).await?;
        if belongs.is_none() {
            return Err(AppError::Validation("La mission n'appartient pas à cet agent.".into()));
        }
    }
    let result = sqlx::query(
        "UPDATE memory_entries SET kind=?,key=?,content=?,run_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
         WHERE id=? AND agent_id=?"
    )
    .bind(&input.kind).bind(&input.key).bind(input.content.trim()).bind(&input.run_id)
    .bind(&memory_id).bind(&agent_id).execute(&db.pool).await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Mémoire introuvable pour cet agent.".into()));
    }
    let row = sqlx::query("SELECT id,agent_id,kind,key,content,run_id,created_at,updated_at FROM memory_entries WHERE id=? AND agent_id=?")
        .bind(memory_id).bind(agent_id).fetch_one(&db.pool).await?;
    Ok(from_row(row))
}

#[tauri::command]
pub async fn memory_delete(
    agent_id: String,
    memory_id: String,
    db: State<'_, Database>,
) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM memory_entries WHERE id=? AND agent_id=?")
        .bind(memory_id).bind(agent_id).execute(&db.pool).await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Mémoire introuvable pour cet agent.".into()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn memory_input_rejects_unknown_kinds_and_empty_content() {
        assert!(validate(&MemoryInput { kind: "vector".into(), key: None, content: "x".into(), run_id: None }).is_err());
        assert!(validate(&MemoryInput { kind: "persistent".into(), key: None, content: "  ".into(), run_id: None }).is_err());
        assert!(validate(&MemoryInput { kind: "structured".into(), key: Some("profile".into()), content: "{\"role\":\"dev\"}".into(), run_id: None }).is_ok());
    }
}
