use serde::Serialize;
use sqlx::{Row, SqlitePool};
use tauri::State;

use crate::{core::error::{AppError, AppResult}, database::Database};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalSearchResult {
    pub id: String,
    pub category: String,
    pub title: String,
    pub subtitle: String,
    pub snippet: String,
    pub route: String,
    pub agent_id: Option<String>,
}

fn push_row(
    results: &mut Vec<GlobalSearchResult>,
    row: sqlx::sqlite::SqliteRow,
    category: &str,
    title: String,
    subtitle: String,
    snippet: String,
    route: &str,
    agent_id: Option<String>,
) {
    results.push(GlobalSearchResult {
        id: row.get("id"),
        category: category.into(),
        title,
        subtitle,
        snippet,
        route: route.into(),
        agent_id,
    });
}

async fn search_in_pool(pool: &SqlitePool, needle: &str) -> AppResult<Vec<GlobalSearchResult>> {
    let q = needle.to_lowercase();
    let mut results = Vec::new();

    let rows = sqlx::query(
        "SELECT id,name,description FROM agents
         WHERE instr(lower(name),?)>0 OR instr(lower(description),?)>0
         ORDER BY updated_at DESC LIMIT 10"
    ).bind(&q).bind(&q).fetch_all(pool).await?;
    for row in rows {
        let id: String = row.get("id");
        let name: String = row.get("name");
        let description: String = row.get("description");
        results.push(GlobalSearchResult {
            id, category: "agent".into(), title: name,
            subtitle: "Agent".into(), snippet: description,
            route: "/agents".into(), agent_id: None,
        });
    }

    let rows = sqlx::query(
        "SELECT r.id,r.agent_id,r.mission,a.name AS agent_name
         FROM agent_runs r JOIN agents a ON a.id=r.agent_id
         WHERE instr(lower(r.mission),?)>0
         ORDER BY r.started_at DESC LIMIT 10"
    ).bind(&q).fetch_all(pool).await?;
    for row in rows {
        let agent_id: String = row.get("agent_id");
        let agent_name: String = row.get("agent_name");
        let mission: String = row.get("mission");
        let id: String = row.get("id");
        results.push(GlobalSearchResult {
            id, category: "mission".into(), title: mission.clone(),
            subtitle: format!("Mission · {agent_name}"), snippet: mission,
            route: "/agents".into(), agent_id: Some(agent_id),
        });
    }

    let rows = sqlx::query(
        "SELECT m.id,m.content,m.role,r.agent_id,a.name AS agent_name
         FROM agent_messages m
         JOIN agent_runs r ON r.id=m.run_id
         JOIN agents a ON a.id=r.agent_id
         WHERE instr(lower(m.content),?)>0
         ORDER BY m.created_at DESC LIMIT 10"
    ).bind(&q).fetch_all(pool).await?;
    for row in rows {
        let agent_id: String = row.get("agent_id");
        let agent_name: String = row.get("agent_name");
        let role: String = row.get("role");
        let content: String = row.get("content");
        let id: String = row.get("id");
        results.push(GlobalSearchResult {
            id, category: "conversation".into(), title: agent_name.clone(),
            subtitle: format!("Conversation · {agent_name} · {role}"), snippet: content,
            route: "/agents".into(), agent_id: Some(agent_id),
        });
    }

    let rows = sqlx::query(
        "SELECT m.id,m.agent_id,m.kind,m.key,m.content,a.name AS agent_name
         FROM memory_entries m JOIN agents a ON a.id=m.agent_id
         WHERE instr(lower(m.content),?)>0 OR instr(lower(COALESCE(m.key,'')),?)>0
         ORDER BY m.updated_at DESC LIMIT 10"
    ).bind(&q).bind(&q).fetch_all(pool).await?;
    for row in rows {
        let agent_id: String = row.get("agent_id");
        let agent_name: String = row.get("agent_name");
        let kind: String = row.get("kind");
        let key: Option<String> = row.get("key");
        let content: String = row.get("content");
        let id: String = row.get("id");
        results.push(GlobalSearchResult {
            id, category: "memory".into(),
            title: key.unwrap_or_else(|| agent_name.clone()),
            subtitle: format!("Mémoire · {kind} · {agent_name}"), snippet: content,
            route: "/memory".into(), agent_id: Some(agent_id),
        });
    }

    for descriptor in crate::tools::registry::registry() {
        if descriptor.name.to_lowercase().contains(&q)
            || descriptor.id.to_lowercase().contains(&q)
            || descriptor.description.to_lowercase().contains(&q)
        {
            let enabled: Option<i64> = sqlx::query_scalar(
                "SELECT enabled FROM tool_registry WHERE tool_id=?"
            ).bind(descriptor.id).fetch_optional(pool).await?;
            results.push(GlobalSearchResult {
                id: descriptor.id.into(), category: "tool".into(),
                title: descriptor.name.into(),
                subtitle: if enabled.unwrap_or(0) != 0 { "Outil activé".into() } else { "Outil désactivé".into() },
                snippet: descriptor.description.into(), route: "/tools".into(),
                agent_id: None,
            });
        }
    }

    results.truncate(50);
    Ok(results)
}

#[tauri::command]
pub async fn global_search(query: String, db: State<'_, Database>) -> AppResult<Vec<GlobalSearchResult>> {
    let needle = query.trim();
    if needle.len() < 2 || needle.len() > 200 {
        return Err(AppError::Validation("La recherche doit contenir entre 2 et 200 caractères.".into()));
    }
    search_in_pool(&db.pool, needle).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::{init, DB_FILE_NAME};

    #[tokio::test]
    async fn searches_agents_missions_conversations_memories_and_tools() {
        let dir = tempfile::tempdir().unwrap();
        let db = init(dir.path().join(DB_FILE_NAME)).await.unwrap();
        sqlx::query("INSERT INTO agents(id,name,description,model_id) VALUES('a1','Orion','Agent de recherche','test/model')")
            .execute(&db.pool).await.unwrap();
        sqlx::query("INSERT INTO agent_runs(id,agent_id,mission,model_id) VALUES('r1','a1','Analyser le projet Orion','test/model')")
            .execute(&db.pool).await.unwrap();
        sqlx::query("INSERT INTO agent_messages(id,run_id,seq,role,content) VALUES('msg1','r1',0,'assistant','Le rapport Orion est prêt')")
            .execute(&db.pool).await.unwrap();
        sqlx::query("INSERT INTO memory_entries(id,agent_id,kind,key,content) VALUES('mem1','a1','persistent','projet','Contexte Orion')")
            .execute(&db.pool).await.unwrap();

        let results = search_in_pool(&db.pool, "orion").await.unwrap();
        for category in ["agent", "mission", "conversation", "memory"] {
            assert!(results.iter().any(|r| r.category == category), "missing {category}");
        }
        let tools = search_in_pool(&db.pool, "calculator").await.unwrap();
        assert!(tools.iter().any(|r| r.category == "tool" && r.id == "calculator"));
    }
}
