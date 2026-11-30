use serde::{Deserialize,Serialize};
use serde_json::Value;
use tauri::State;
use crate::{core::error::{AppError,AppResult},database::Database,orchestrator::{PlannedTask,validate_dag}};

#[derive(Debug,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct TaskInput { pub id:String, pub title:String, #[serde(default)] pub instructions:String, #[serde(default)] pub agent_id:Option<String>, #[serde(default)] pub depends_on:Vec<String> }
#[derive(Debug,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct PlanInput { pub objective:String, #[serde(default="default_strategy")] pub strategy:String, pub tasks:Vec<TaskInput> }
fn default_strategy()->String{"hybrid".into()}
#[derive(Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct PlanSnapshot { pub id:String, pub objective:String, pub strategy:String, pub status:String, pub tasks:Vec<Value> }

#[tauri::command]
pub async fn orchestrator_create_plan(input:PlanInput,db:State<'_,Database>)->AppResult<PlanSnapshot>{
 if input.objective.trim().is_empty()||input.objective.len()>100_000{return Err(AppError::Validation("Objectif vide ou trop long.".into()))}
 if !["sequential","parallel","hybrid"].contains(&input.strategy.as_str())||input.tasks.is_empty()||input.tasks.len()>100{return Err(AppError::Validation("Stratégie invalide ou nombre de tâches hors limites (1 à 100).".into()))}
 for task in &input.tasks {if task.id.trim().is_empty()||task.id.len()>80||task.title.trim().is_empty()||task.title.len()>500||task.instructions.len()>20_000{return Err(AppError::Validation("Tâche invalide.".into()))}}
 let dag:Vec<PlannedTask>=input.tasks.iter().map(|t|PlannedTask{id:t.id.clone(),depends_on:t.depends_on.clone()}).collect();
 validate_dag(&dag)?;
 for task in &input.tasks {if let Some(agent)=&task.agent_id {let found:Option<String>=sqlx::query_scalar("SELECT id FROM agents WHERE id=?").bind(agent).fetch_optional(&db.pool).await?;if found.is_none(){return Err(AppError::NotFound(format!("Agent {agent}")))}}}
 let id=uuid::Uuid::new_v4().to_string();let mut tx=db.pool.begin().await?;
 sqlx::query("INSERT INTO orchestration_runs(id,objective,strategy) VALUES(?,?,?)").bind(&id).bind(input.objective.trim()).bind(&input.strategy).execute(&mut *tx).await?;
 for (position,task) in input.tasks.iter().enumerate(){
  sqlx::query("INSERT INTO orchestration_tasks(id,orchestration_id,agent_id,title,instructions,position) VALUES(?,?,?,?,?,?)").bind(&task.id).bind(&id).bind(&task.agent_id).bind(task.title.trim()).bind(&task.instructions).bind(position as i64).execute(&mut *tx).await?;
 }
 for task in &input.tasks {for dep in &task.depends_on {sqlx::query("INSERT INTO orchestration_dependencies(task_id,depends_on_task_id) VALUES(?,?)").bind(&task.id).bind(dep).execute(&mut *tx).await?;}}
 tx.commit().await?;
 orchestrator_get_plan(id,db).await
}

#[tauri::command]
pub async fn orchestrator_get_plan(orchestration_id:String,db:State<'_,Database>)->AppResult<PlanSnapshot>{
 let run:Option<(String,String,String)>=sqlx::query_as("SELECT objective,strategy,status FROM orchestration_runs WHERE id=?").bind(&orchestration_id).fetch_optional(&db.pool).await?;
 let Some((objective,strategy,status))=run else{return Err(AppError::NotFound("Plan d'orchestration introuvable.".into()))};
 let rows=sqlx::query("SELECT id,agent_id,title,instructions,status,result,error,position FROM orchestration_tasks WHERE orchestration_id=? ORDER BY position").bind(&orchestration_id).fetch_all(&db.pool).await?;
 use sqlx::Row;
 let mut tasks=Vec::new();
 for row in rows {let id:String=row.get("id");let deps:Vec<String>=sqlx::query_scalar("SELECT depends_on_task_id FROM orchestration_dependencies WHERE task_id=? ORDER BY depends_on_task_id").bind(&id).fetch_all(&db.pool).await?;
 tasks.push(serde_json::json!({"id":id,"agentId":row.get::<Option<String>,_>("agent_id"),"title":row.get::<String,_>("title"),"instructions":row.get::<String,_>("instructions"),"status":row.get::<String,_>("status"),"result":row.get::<Option<String>,_>("result"),"error":row.get::<Option<String>,_>("error"),"position":row.get::<i64,_>("position"),"dependsOn":deps}));}
 Ok(PlanSnapshot{id:orchestration_id,objective,strategy,status,tasks})
}

/// Returns all tasks whose dependencies are completed. In hybrid mode these tasks form
/// the current parallel batch; sequential mode returns only the first ready task.
#[tauri::command]
pub async fn orchestrator_ready_tasks(orchestration_id:String,db:State<'_,Database>)->AppResult<Vec<Value>>{
 let strategy:Option<String>=sqlx::query_scalar("SELECT strategy FROM orchestration_runs WHERE id=?").bind(&orchestration_id).fetch_optional(&db.pool).await?;
 let strategy=strategy.ok_or_else(||AppError::NotFound("Plan d'orchestration introuvable.".into()))?;
 let rows=sqlx::query("SELECT id,agent_id,title,instructions,status,result,error,position FROM orchestration_tasks WHERE orchestration_id=? AND status='pending' ORDER BY position").bind(&orchestration_id).fetch_all(&db.pool).await?;
 use sqlx::Row;
 let mut ready=Vec::new();
 for row in rows {
  let id:String=row.get("id");
  let deps:Vec<String>=sqlx::query_scalar("SELECT depends_on_task_id FROM orchestration_dependencies WHERE task_id=? ORDER BY depends_on_task_id").bind(&id).fetch_all(&db.pool).await?;
  let mut complete=true;
  for dep in &deps {let status:Option<String>=sqlx::query_scalar("SELECT status FROM orchestration_tasks WHERE id=? AND orchestration_id=?").bind(dep).bind(&orchestration_id).fetch_optional(&db.pool).await?;if status.as_deref()!=Some("completed"){complete=false;break}}
  if complete {ready.push(serde_json::json!({"id":id,"agentId":row.get::<Option<String>,_>("agent_id"),"title":row.get::<String,_>("title"),"instructions":row.get::<String,_>("instructions"),"status":row.get::<String,_>("status"),"result":row.get::<Option<String>,_>("result"),"error":row.get::<Option<String>,_>("error"),"position":row.get::<i64,_>("position"),"dependsOn":deps}));if strategy=="sequential"{break}}
 }
 Ok(ready)
}
#[tauri::command]
pub async fn orchestrator_update_task(orchestration_id:String,task_id:String,status:String,result:Option<String>,error:Option<String>,db:State<'_,Database>)->AppResult<()>{
 if !["running","completed","failed","cancelled","pending"].contains(&status.as_str())||result.as_ref().is_some_and(|s|s.len()>100_000)||error.as_ref().is_some_and(|s|s.len()>4000){return Err(AppError::Validation("Mise à jour de tâche invalide.".into()))}
 let mut tx=db.pool.begin().await?;
 let changed=sqlx::query("UPDATE orchestration_tasks SET status=?,result=?,error=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND orchestration_id=?").bind(&status).bind(result).bind(error).bind(&task_id).bind(&orchestration_id).execute(&mut *tx).await?;
 if changed.rows_affected()==0{return Err(AppError::NotFound("Tâche introuvable.".into()))}
 let remaining:i64=sqlx::query_scalar("SELECT COUNT(*) FROM orchestration_tasks WHERE orchestration_id=? AND status NOT IN ('completed','cancelled')").bind(&orchestration_id).fetch_one(&mut *tx).await?;
 let failed:i64=sqlx::query_scalar("SELECT COUNT(*) FROM orchestration_tasks WHERE orchestration_id=? AND status='failed'").bind(&orchestration_id).fetch_one(&mut *tx).await?;
 let next=if remaining==0{"completed"}else if failed>0{"failed"}else{"running"};
 sqlx::query("UPDATE orchestration_runs SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(next).bind(&orchestration_id).execute(&mut *tx).await?;
 tx.commit().await?;Ok(())
}
