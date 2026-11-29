use serde::{Deserialize, Serialize};
use sqlx::Row;
use tauri::State;

use crate::{core::error::{AppError, AppResult}, database::Database};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamMember {
    pub agent_id: String,
    pub agent_name: String,
    pub role: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentTeam {
    pub id: String,
    pub name: String,
    pub objective: String,
    pub members: Vec<TeamMember>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamMemberInput {
    pub agent_id: String,
    pub role: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamInput {
    pub name: String,
    #[serde(default)]
    pub objective: String,
    pub members: Vec<TeamMemberInput>,
}

fn validate(input: &TeamInput) -> AppResult<()> {
    if input.name.trim().is_empty() || input.name.trim().len() > 120 {
        return Err(AppError::Validation("Le nom de l'équipe doit contenir 1 à 120 caractères.".into()));
    }
    if input.objective.len() > 5000 {
        return Err(AppError::Validation("L'objectif ne peut pas dépasser 5000 caractères.".into()));
    }
    if input.members.is_empty() || input.members.len() > 50 {
        return Err(AppError::Validation("Une équipe doit contenir entre 1 et 50 agents.".into()));
    }
    let mut ids = std::collections::HashSet::new();
    for member in &input.members {
        if member.agent_id.trim().is_empty() || !ids.insert(&member.agent_id) {
            return Err(AppError::Validation("Les agents d'une équipe doivent être uniques.".into()));
        }
        if member.role.trim().is_empty() || member.role.trim().len() > 120 {
            return Err(AppError::Validation("Chaque rôle doit contenir 1 à 120 caractères.".into()));
        }
    }
    Ok(())
}

async fn load_team(pool: &sqlx::SqlitePool, id: &str) -> AppResult<AgentTeam> {
    let row = sqlx::query("SELECT id, name, objective FROM agent_teams WHERE id = ?")
        .bind(id).fetch_optional(pool).await?
        .ok_or_else(|| AppError::NotFound(format!("Équipe {id}")))?;
    let members = sqlx::query(
        "SELECT m.agent_id, a.name AS agent_name, m.role
         FROM agent_team_members m JOIN agents a ON a.id = m.agent_id
         WHERE m.team_id = ? ORDER BY m.sort_order, a.name"
    ).bind(id).fetch_all(pool).await?;
    Ok(AgentTeam {
        id: row.get("id"),
        name: row.get("name"),
        objective: row.get("objective"),
        members: members.into_iter().map(|r| TeamMember {
            agent_id: r.get("agent_id"),
            agent_name: r.get("agent_name"),
            role: r.get("role"),
        }).collect(),
    })
}

#[tauri::command]
pub async fn teams_list(db: State<'_, Database>) -> AppResult<Vec<AgentTeam>> {
    let ids: Vec<String> = sqlx::query_scalar("SELECT id FROM agent_teams ORDER BY updated_at DESC")
        .fetch_all(&db.pool).await?;
    let mut teams = Vec::with_capacity(ids.len());
    for id in ids { teams.push(load_team(&db.pool, &id).await?); }
    Ok(teams)
}

#[tauri::command]
pub async fn teams_create(input: TeamInput, db: State<'_, Database>) -> AppResult<AgentTeam> {
    validate(&input)?;
    let id = uuid::Uuid::new_v4().to_string();
    let mut tx = db.pool.begin().await?;
    sqlx::query("INSERT INTO agent_teams(id, name, objective) VALUES(?, ?, ?)")
        .bind(&id).bind(input.name.trim()).bind(input.objective.trim())
        .execute(&mut *tx).await?;
    for (index, member) in input.members.iter().enumerate() {
        sqlx::query("INSERT INTO agent_team_members(team_id, agent_id, role, sort_order) VALUES(?, ?, ?, ?)")
            .bind(&id).bind(&member.agent_id).bind(member.role.trim()).bind(index as i64)
            .execute(&mut *tx).await?;
    }
    tx.commit().await?;
    load_team(&db.pool, &id).await
}

#[tauri::command]
pub async fn teams_delete(team_id: String, db: State<'_, Database>) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM agent_teams WHERE id = ?")
        .bind(&team_id).execute(&db.pool).await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Équipe {team_id}")));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_empty_team_and_members() {
        let input = TeamInput { name: " ".into(), objective: String::new(), members: vec![] };
        assert!(validate(&input).is_err());
    }

    #[test]
    fn rejects_duplicate_agents_and_empty_roles() {
        let duplicate = TeamInput {
            name: "Team".into(), objective: "Goal".into(),
            members: vec![
                TeamMemberInput { agent_id: "a1".into(), role: "Lead".into() },
                TeamMemberInput { agent_id: "a1".into(), role: "QA".into() },
            ],
        };
        assert!(validate(&duplicate).is_err());
        let empty_role = TeamInput {
            name: "Team".into(), objective: "Goal".into(),
            members: vec![TeamMemberInput { agent_id: "a1".into(), role: " ".into() }],
        };
        assert!(validate(&empty_role).is_err());
    }

    #[test]
    fn accepts_team_with_named_roles() {
        let input = TeamInput {
            name: "Release team".into(), objective: "Prepare release".into(),
            members: vec![
                TeamMemberInput { agent_id: "a1".into(), role: "Developer".into() },
                TeamMemberInput { agent_id: "a2".into(), role: "Reviewer".into() },
            ],
        };
        assert!(validate(&input).is_ok());
    }
}
