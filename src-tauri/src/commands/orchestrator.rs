use std::sync::Arc;
use serde::{Deserialize,Serialize};
use serde_json::Value;
use tauri::{ipc::{Channel,InvokeResponseBody},AppHandle,State};
use crate::{
 core::error::{AppError,AppResult},
 database::Database,
 openrouter::OpenRouterClient,
 commands::{agents::{self,AgentsState,RunEvent},openrouter::OpenRouterState,skills},
 security::secrets::{self,OPENROUTER_API_KEY},
 orchestrator::{PlannedTask,validate_dag},
};

#[derive(Debug,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct TaskInput { pub id:String, pub title:String, #[serde(default)] pub instructions:String, #[serde(default)] pub agent_id:Option<String>, #[serde(default)] pub depends_on:Vec<String> }
#[derive(Debug,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct PlanInput { pub objective:String, #[serde(default="default_strategy")] pub strategy:String, #[serde(default)] pub team_id:Option<String>, pub tasks:Vec<TaskInput> }
fn default_strategy()->String{"hybrid".into()}
#[derive(Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct PlanSnapshot { pub id:String, pub objective:String, pub strategy:String, pub status:String, pub team_id:Option<String>, pub tasks:Vec<Value> }

#[derive(Debug,Clone,Serialize)]
#[serde(tag="type",rename_all="camelCase")]
pub enum OrchestrationEvent {
 TaskStarted { orchestration_id:String, task_id:String, agent_id:String },
 AgentEvent { orchestration_id:String, task_id:String, event:Value },
 TaskFinished { orchestration_id:String, task_id:String, status:String, run_id:Option<String>, result:Option<String>, error:Option<String> },
 PlanFinished { orchestration_id:String, status:String },
}

#[derive(Debug,Clone)]
struct ReadyTask { id:String, agent_id:Option<String>, title:String, instructions:String, depends_on:Vec<String> }

async fn load_ready_tasks(db:&Database,orchestration_id:&str,strategy:&str)->AppResult<Vec<ReadyTask>>{
 let rows=sqlx::query("SELECT id,agent_id,title,instructions FROM orchestration_tasks WHERE orchestration_id=? AND status='pending' ORDER BY position")
  .bind(orchestration_id).fetch_all(&db.pool).await?;
 use sqlx::Row;
 let mut ready=Vec::new();
 for row in rows {
  let id:String=row.get("id");
  let deps:Vec<String>=sqlx::query_scalar("SELECT depends_on_task_id FROM orchestration_dependencies WHERE task_id=? ORDER BY depends_on_task_id")
   .bind(&id).fetch_all(&db.pool).await?;
  let mut complete=true;
  for dep in &deps {
   let status:Option<String>=sqlx::query_scalar("SELECT status FROM orchestration_tasks WHERE id=? AND orchestration_id=?")
    .bind(dep).bind(orchestration_id).fetch_optional(&db.pool).await?;
   if status.as_deref()!=Some("completed"){complete=false;break}
  }
  if complete {
   ready.push(ReadyTask{id,agent_id:row.get("agent_id"),title:row.get("title"),instructions:row.get("instructions"),depends_on:deps});
   if strategy=="sequential"{break}
  }
 }
 Ok(ready)
}

async fn set_task_status(db:&Database,orchestration_id:&str,task_id:&str,status:&str,result:Option<&str>,error:Option<&str>)->AppResult<()>{
 let mut tx=db.pool.begin().await?;
 let changed=sqlx::query("UPDATE orchestration_tasks SET status=?,result=?,error=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND orchestration_id=?")
  .bind(status).bind(result).bind(error).bind(task_id).bind(orchestration_id).execute(&mut *tx).await?;
 if changed.rows_affected()==0{return Err(AppError::NotFound("Tâche introuvable.".into()))}
 let failed:i64=sqlx::query_scalar("SELECT COUNT(*) FROM orchestration_tasks WHERE orchestration_id=? AND status='failed'").bind(orchestration_id).fetch_one(&mut *tx).await?;
 let cancelled:i64=sqlx::query_scalar("SELECT COUNT(*) FROM orchestration_tasks WHERE orchestration_id=? AND status='cancelled'").bind(orchestration_id).fetch_one(&mut *tx).await?;
 let unfinished:i64=sqlx::query_scalar("SELECT COUNT(*) FROM orchestration_tasks WHERE orchestration_id=? AND status NOT IN ('completed','cancelled')").bind(orchestration_id).fetch_one(&mut *tx).await?;
 let next=if failed>0{"failed"}else if cancelled>0{"cancelled"}else if unfinished==0{"completed"}else{"running"};
 sqlx::query("UPDATE orchestration_runs SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?")
  .bind(next).bind(orchestration_id).execute(&mut *tx).await?;
 tx.commit().await?;Ok(())
}

#[tauri::command]
pub async fn orchestrator_create_plan(mut input:PlanInput,db:State<'_,Database>)->AppResult<PlanSnapshot>{
 if input.objective.trim().is_empty()||input.objective.len()>20_000{return Err(AppError::Validation("Objectif vide ou trop long.".into()))}
 if !["sequential","parallel","hybrid"].contains(&input.strategy.as_str())||input.tasks.is_empty()||input.tasks.len()>100{return Err(AppError::Validation("Stratégie invalide ou nombre de tâches hors limites (1 à 100).".into()))}
 for task in &input.tasks {if task.id.trim().is_empty()||task.id.len()>80||task.title.trim().is_empty()||task.title.len()>500||task.instructions.len()>20_000{return Err(AppError::Validation("Tâche invalide.".into()))}}
 let dag:Vec<PlannedTask>=input.tasks.iter().map(|t|PlannedTask{id:t.id.clone(),depends_on:t.depends_on.clone()}).collect();
 validate_dag(&dag)?;
 if let Some(team_id)=input.team_id.as_deref() {
  let team:Option<(String,String)>=sqlx::query_as("SELECT name,objective FROM agent_teams WHERE id=?").bind(team_id).fetch_optional(&db.pool).await?;
  let Some((team_name,team_objective))=team else{return Err(AppError::NotFound(format!("Équipe {team_id}")))};
  let members:Vec<(String,String)>=sqlx::query_as("SELECT agent_id,role FROM agent_team_members WHERE team_id=? ORDER BY sort_order,agent_id").bind(team_id).fetch_all(&db.pool).await?;
  if members.is_empty(){return Err(AppError::Validation("L'équipe sélectionnée ne contient aucun agent.".into()))}
  let mut cursor=0usize;
  for task in &mut input.tasks {
   if let Some(agent)=task.agent_id.as_ref() {
    let member=members.iter().find(|(id,_)|id==agent).ok_or_else(||AppError::Validation(format!("L'agent {agent} ne fait pas partie de l'équipe {team_name}.")))?;
    task.instructions=format!("Équipe : {team_name}\nObjectif de l'équipe : {team_objective}\nRôle de l'agent : {}\n\n{}",member.1,task.instructions);
   } else {
    let member=&members[cursor % members.len()];
    task.agent_id=Some(member.0.clone());
    task.instructions=format!("Équipe : {team_name}\nObjectif de l'équipe : {team_objective}\nRôle de l'agent : {}\n\n{}",member.1,task.instructions);
    cursor+=1;
   }
  }
 }
 for task in &input.tasks {if let Some(agent)=&task.agent_id {let found:Option<String>=sqlx::query_scalar("SELECT id FROM agents WHERE id=?").bind(agent).fetch_optional(&db.pool).await?;if found.is_none(){return Err(AppError::NotFound(format!("Agent {agent}")))}}}
 let id=uuid::Uuid::new_v4().to_string();let mut tx=db.pool.begin().await?;
 sqlx::query("INSERT INTO orchestration_runs(id,objective,strategy,team_id) VALUES(?,?,?,?)").bind(&id).bind(input.objective.trim()).bind(&input.strategy).bind(&input.team_id).execute(&mut *tx).await?;
 for (position,task) in input.tasks.iter().enumerate(){
  sqlx::query("INSERT INTO orchestration_tasks(id,orchestration_id,agent_id,title,instructions,position) VALUES(?,?,?,?,?,?)")
   .bind(&task.id).bind(&id).bind(&task.agent_id).bind(task.title.trim()).bind(&task.instructions).bind(position as i64).execute(&mut *tx).await?;
 }
 for task in &input.tasks {for dep in &task.depends_on {sqlx::query("INSERT INTO orchestration_dependencies(task_id,depends_on_task_id) VALUES(?,?)").bind(&task.id).bind(dep).execute(&mut *tx).await?;}}
 tx.commit().await?;
 orchestrator_get_plan(id,db).await
}

#[tauri::command]
pub async fn orchestrator_get_plan(orchestration_id:String,db:State<'_,Database>)->AppResult<PlanSnapshot>{
 let run:Option<(String,String,String,Option<String>)>=sqlx::query_as("SELECT objective,strategy,status,team_id FROM orchestration_runs WHERE id=?").bind(&orchestration_id).fetch_optional(&db.pool).await?;
 let Some((objective,strategy,status,team_id))=run else{return Err(AppError::NotFound("Plan d'orchestration introuvable.".into()))};
 let rows=sqlx::query("SELECT id,agent_id,title,instructions,status,result,error,position,verification_criteria,verification_status,verification_result FROM orchestration_tasks WHERE orchestration_id=? ORDER BY position").bind(&orchestration_id).fetch_all(&db.pool).await?;
 use sqlx::Row;
 let mut tasks=Vec::new();
 for row in rows {let id:String=row.get("id");let deps:Vec<String>=sqlx::query_scalar("SELECT depends_on_task_id FROM orchestration_dependencies WHERE task_id=? ORDER BY depends_on_task_id").bind(&id).fetch_all(&db.pool).await?;
 tasks.push(serde_json::json!({"id":id,"agentId":row.get::<Option<String>,_>("agent_id"),"title":row.get::<String,_>("title"),"instructions":row.get::<String,_>("instructions"),"status":row.get::<String,_>("status"),"result":row.get::<Option<String>,_>("result"),"error":row.get::<Option<String>,_>("error"),"position":row.get::<i64,_>("position"),"dependsOn":deps,"verificationCriteria":row.get::<String,_>("verification_criteria"),"verificationStatus":row.get::<String,_>("verification_status"),"verificationResult":row.get::<Option<String>,_>("verification_result")}));}
 Ok(PlanSnapshot{id:orchestration_id,objective,strategy,status,team_id,tasks})
}

#[tauri::command]
pub async fn orchestrator_ready_tasks(orchestration_id:String,db:State<'_,Database>)->AppResult<Vec<Value>>{
 let strategy:Option<String>=sqlx::query_scalar("SELECT strategy FROM orchestration_runs WHERE id=?").bind(&orchestration_id).fetch_optional(&db.pool).await?;
 let strategy=strategy.ok_or_else(||AppError::NotFound("Plan d'orchestration introuvable.".into()))?;
 let ready=load_ready_tasks(&db,&orchestration_id,&strategy).await?;
 Ok(ready.into_iter().map(|t|serde_json::json!({"id":t.id,"agentId":t.agent_id,"title":t.title,"instructions":t.instructions,"status":"pending","dependsOn":t.depends_on})).collect())
}

async fn execute_one_task(
 app:&AppHandle,db:&Database,client:&OpenRouterClient,agents_state:&AgentsState,
 orchestration_id:&str,objective:&str,task:ReadyTask,key:&str,event_sink:Arc<Channel<OrchestrationEvent>>,
)->AppResult<()>{
 let agent_id=task.agent_id.clone().ok_or_else(||AppError::Validation(format!("Aucun agent affecté à la tâche '{}'.",task.title)))?;
 let agent_status:Option<String>=sqlx::query_scalar("SELECT status FROM agents WHERE id=?").bind(&agent_id).fetch_optional(&db.pool).await?;
 if agent_status.as_deref()!=Some("idle") {
  let message=format!("L'agent affecté à '{}' n'est pas disponible.",task.title);
  set_task_status(db,orchestration_id,&task.id,"failed",None,Some(&message)).await?;
  let _=event_sink.send(OrchestrationEvent::TaskFinished{orchestration_id:orchestration_id.into(),task_id:task.id,status:"failed".into(),run_id:None,result:None,error:Some(message.clone())});
  return Err(AppError::Validation(message))
 }
 set_task_status(db,orchestration_id,&task.id,"running",None,None).await?;
 let mission=if task.instructions.trim().is_empty(){format!("Objectif global : {objective}\n\nTâche à réaliser : {}",task.title)}else{format!("Objectif global : {objective}\n\nTâche : {}\n\nInstructions : {}",task.title,task.instructions)};
 event_sink.send(OrchestrationEvent::TaskStarted{orchestration_id:orchestration_id.into(),task_id:task.id.clone(),agent_id:agent_id.clone()}).ok();
 let event_plan=orchestration_id.to_string();let event_task=task.id.clone();let sink=event_sink.clone();
 let channel=Channel::<RunEvent>::new(move|body|{
  if let InvokeResponseBody::Json(json)=body {if let Ok(event)=serde_json::from_str::<Value>(&json){let _=sink.send(OrchestrationEvent::AgentEvent{orchestration_id:event_plan.clone(),task_id:event_task.clone(),event});}}
  Ok(())
 });
 let skill_context=skills::activation_context(app,&mission);
 let run_id=match agents::run_agent_runtime(agent_id,mission,channel,db,client,agents_state,key.to_string(),skill_context).await{Ok(id)=>id,Err(error)=>{let message=error.to_string();let _=set_task_status(db,orchestration_id,&task.id,"failed",None,Some(&message)).await;let _=event_sink.send(OrchestrationEvent::TaskFinished{orchestration_id:orchestration_id.into(),task_id:task.id,status:"failed".into(),run_id:None,result:None,error:Some(message)});return Err(error)}};
 let (status,error):(String,Option<String>)=sqlx::query_as("SELECT status,error FROM agent_runs WHERE id=?").bind(&run_id).fetch_one(&db.pool).await?;
 let result:Option<String>=sqlx::query_scalar("SELECT content FROM agent_messages WHERE run_id=? AND role='assistant' ORDER BY seq DESC LIMIT 1").bind(&run_id).fetch_optional(&db.pool).await?;
 let task_status=match status.as_str(){"completed"=>"completed","cancelled"=>"cancelled",_=>"failed"};
 set_task_status(db,orchestration_id,&task.id,task_status,result.as_deref(),error.as_deref()).await?;
 event_sink.send(OrchestrationEvent::TaskFinished{orchestration_id:orchestration_id.into(),task_id:task.id, status:task_status.into(),run_id:Some(run_id),result,error}).ok();
 Ok(())
}

#[tauri::command]
pub async fn orchestrator_start(
 app:AppHandle,orchestration_id:String,on_event:Channel<OrchestrationEvent>,
 db:State<'_,Database>,or:State<'_,OpenRouterState>,agents_state:State<'_,AgentsState>,
)->AppResult<PlanSnapshot>{
 let (objective,strategy,status):(String,String,String)=sqlx::query_as("SELECT objective,strategy,status FROM orchestration_runs WHERE id=?").bind(&orchestration_id).fetch_optional(&db.pool).await?
  .ok_or_else(||AppError::NotFound("Plan d'orchestration introuvable.".into()))?;
 if status!="planned"{return Err(AppError::Validation("Seuls les plans planifiés peuvent être démarrés.".into()))}
 let key=secrets::get(OPENROUTER_API_KEY)?.ok_or_else(||AppError::NotConfigured("Configurez la clé OpenRouter.".into()))?;
 sqlx::query("UPDATE orchestration_runs SET status='running',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(&orchestration_id).execute(&db.pool).await?;
 let sink=Arc::new(on_event);
 loop {
  let mut ready=load_ready_tasks(&db,&orchestration_id,&strategy).await?;
  if ready.is_empty(){
   let pending:i64=sqlx::query_scalar("SELECT COUNT(*) FROM orchestration_tasks WHERE orchestration_id=? AND status='pending'").bind(&orchestration_id).fetch_one(&db.pool).await?;
   if pending>0 {sqlx::query("UPDATE orchestration_runs SET status='failed',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(&orchestration_id).execute(&db.pool).await?;return Err(AppError::Validation("Des tâches restent bloquées car leurs dépendances ne sont pas terminées.".into()))}
   break
  }
  if ready.iter().any(|t|t.agent_id.is_none()){
   for task in ready.iter().filter(|t|t.agent_id.is_none()) {
    let message="Aucun agent affecté à cette tâche.";
    set_task_status(&db,&orchestration_id,&task.id,"failed",None,Some(message)).await?;
    let _=sink.send(OrchestrationEvent::TaskFinished{orchestration_id:orchestration_id.clone(),task_id:task.id.clone(),status:"failed".into(),run_id:None,result:None,error:Some(message.into())});
   }
   return Err(AppError::Validation("Chaque tâche prête doit être affectée à un agent.".into()))
  }
  if strategy=="sequential"{ready.truncate(1)}else{
   let mut seen=std::collections::HashSet::new();
   ready.retain(|t|t.agent_id.as_ref().map_or(false,|id|seen.insert(id.clone())));
   ready.truncate(4);
  }
  let jobs=ready.into_iter().map(|task|execute_one_task(&app,&db,&or.client,&agents_state,&orchestration_id,&objective,task,&key,sink.clone()));
  let outcomes=futures_util::future::join_all(jobs).await;
  if outcomes.iter().any(|r|r.is_err()){
   let message=outcomes.into_iter().find_map(Result::err).map(|e|e.to_string()).unwrap_or_else(||"Erreur d'orchestration.".into());
   sqlx::query("UPDATE orchestration_runs SET status='failed',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(&orchestration_id).execute(&db.pool).await?;
   return Err(AppError::Validation(message))
  }
  let failed:i64=sqlx::query_scalar("SELECT COUNT(*) FROM orchestration_tasks WHERE orchestration_id=? AND status='failed'").bind(&orchestration_id).fetch_one(&db.pool).await?;
  let cancelled:i64=sqlx::query_scalar("SELECT COUNT(*) FROM orchestration_tasks WHERE orchestration_id=? AND status='cancelled'").bind(&orchestration_id).fetch_one(&db.pool).await?;
  if failed>0||cancelled>0{break}
 }
 let snapshot=orchestrator_get_plan(orchestration_id.clone(),db).await?;
 let _=sink.send(OrchestrationEvent::PlanFinished{orchestration_id,status:snapshot.status.clone()});
 Ok(snapshot)
}

#[tauri::command]
pub async fn orchestrator_update_task(orchestration_id:String,task_id:String,status:String,result:Option<String>,error:Option<String>,db:State<'_,Database>)->AppResult<()>{
 if !["running","completed","failed","cancelled","pending"].contains(&status.as_str())||result.as_ref().is_some_and(|s|s.len()>100_000)||error.as_ref().is_some_and(|s|s.len()>4000){return Err(AppError::Validation("Mise à jour de tâche invalide.".into()))}
 set_task_status(&db,&orchestration_id,&task_id,&status,result.as_deref(),error.as_deref()).await
}
