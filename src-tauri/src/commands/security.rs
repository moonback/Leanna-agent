use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::Row;
use tauri::State;
use crate::{audit::{self, Outcome}, core::error::{AppError,AppResult}, database::Database, commands::agents::AgentsState, tools::{registry::descriptor,ToolContext}};

fn action_hash(tool_id:&str, params:&str)->String {
 let mut h=Sha256::new(); h.update(tool_id.as_bytes()); h.update(b"\n"); h.update(params.as_bytes());
 format!("{:x}",h.finalize())
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct ApprovalView { id:String,run_id:String,agent_id:String,agent_name:String,tool_id:String,action:String,params:Value,params_hash:String,affected_paths:Vec<String>,risk_level:String,reason:String,created_at:String }
#[tauri::command]
pub async fn security_pending_approvals(db:State<'_,Database>)->AppResult<Vec<ApprovalView>> {
 let rows=sqlx::query("SELECT p.id,p.run_id,p.agent_id,a.name,p.tool_id,p.action,p.params,p.params_hash,p.affected_paths,p.risk_level,p.reason,p.created_at FROM approval_requests p JOIN agents a ON a.id=p.agent_id WHERE p.status='pending' ORDER BY p.created_at")
 .fetch_all(&db.pool).await?;
 Ok(rows.into_iter().map(|r|ApprovalView{id:r.get("id"),run_id:r.get("run_id"),agent_id:r.get("agent_id"),agent_name:r.get("name"),tool_id:r.get("tool_id"),action:r.get("action"),params:serde_json::from_str(r.get::<String,_>("params").as_str()).unwrap_or(Value::Null),params_hash:r.get("params_hash"),affected_paths:serde_json::from_str(r.get::<String,_>("affected_paths").as_str()).unwrap_or_default(),risk_level:r.get("risk_level"),reason:r.get("reason"),created_at:r.get("created_at")}).collect())
}
#[tauri::command]
pub async fn security_approve_once(approval_id:String,db:State<'_,Database>)->AppResult<Value> {
 let row=sqlx::query("SELECT p.agent_id,p.run_id,p.tool_id,p.params,p.params_hash,p.risk_level,p.tool_execution_id FROM approval_requests p WHERE p.id=? AND p.status='pending'")
 .bind(&approval_id).fetch_optional(&db.pool).await?.ok_or_else(||AppError::NotFound("Approbation déjà traitée ou introuvable.".into()))?;
 let agent:String=row.get("agent_id"); let tool:String=row.get("tool_id"); let params:String=row.get("params"); let expected:String=row.get("params_hash"); let risk:String=row.get("risk_level"); let execution:Option<String>=row.get("tool_execution_id");
 if action_hash(&tool,&params)!=expected { return Err(AppError::Validation("Empreinte SHA-256 invalide : approbation refusée.".into())) }
 if risk=="critical" { return Err(AppError::Validation("Les actions CRITICAL sont toujours refusées.".into())) }
 let args:Value=serde_json::from_str(&params).map_err(|_|AppError::Validation("Paramètres d'approbation invalides.".into()))?;
 let d=descriptor(&tool).ok_or_else(||AppError::NotFound("Outil inconnu.".into()))?;
 let enabled:Option<i64>=sqlx::query_scalar("SELECT enabled FROM tool_registry WHERE tool_id=?").bind(&tool).fetch_optional(&db.pool).await?;
 let policy:Option<String>=sqlx::query_scalar("SELECT policy FROM agent_tools WHERE agent_id=? AND tool_id=?").bind(&agent).bind(&tool).fetch_optional(&db.pool).await?;
 if enabled.unwrap_or(0)==0||policy.as_deref()!=Some("allowed"){return Err(AppError::Validation("Outil désactivé ou révoqué depuis la demande.".into()))}
 let p=sqlx::query("SELECT fs_read,fs_create,fs_modify,fs_delete,execute_enabled,network_enabled,allowed_dirs,allowed_domains,allowed_http_methods,timeout_secs FROM agent_permissions WHERE agent_id=?").bind(&agent).fetch_optional(&db.pool).await?.ok_or_else(||AppError::Validation("Permissions absentes.".into()))?;
 let read:i64=p.get("fs_read");let create:i64=p.get("fs_create");let modify:i64=p.get("fs_modify");let delete:i64=p.get("fs_delete");let execute:i64=p.get("execute_enabled");let network:i64=p.get("network_enabled");
 crate::commands::tools::ensure_tool_execution_enabled(execute!=0)?;
 if d.permissions.iter().any(|permission| *permission=="network") {
  let raw:Option<String>=sqlx::query_scalar("SELECT value FROM application_settings WHERE key='network.policy'").fetch_optional(&db.pool).await?;
  if raw.as_deref().and_then(|v|serde_json::from_str::<String>(v).ok()).as_deref()==Some("disabled") {
   return Err(AppError::Validation("La politique réseau globale est désactivée.".into()));
  }
 }
 for permission in d.permissions {match *permission {
  "fs_read" if read==0=>return Err(AppError::Validation("Lecture non autorisée.".into())),
  "fs_write"=>{
   let raw=args.get("path").and_then(Value::as_str).ok_or_else(||AppError::Validation("Chemin de fichier manquant.".into()))?;
   let roots=serde_json::from_str::<Vec<String>>(p.get::<String,_>("allowed_dirs").as_str()).unwrap_or_default();
   let target=crate::tools::executor::safe_target(raw,&roots,true)?;
   let exists=target.exists();
   let operation=args.get("operation").and_then(Value::as_str).unwrap_or(if exists{"modify"}else{"create"});
   crate::commands::tools::authorize_file_write_operation(operation,exists,create!=0,modify!=0)?;
  },
  "fs_delete" if delete==0=>return Err(AppError::Validation("Suppression non autorisée.".into())),
  "network" if network==0=>return Err(AppError::Validation("Réseau non autorisé.".into())),
  _=>{}
 }}
 let ctx=ToolContext{allowed_dirs:serde_json::from_str(p.get::<String,_>("allowed_dirs").as_str()).unwrap_or_default(),allowed_domains:serde_json::from_str(p.get::<String,_>("allowed_domains").as_str()).unwrap_or_default(),allowed_methods:serde_json::from_str(p.get::<String,_>("allowed_http_methods").as_str()).unwrap_or_else(|_|vec!["GET".into()])};
 crate::tools::executor::validate_arguments(&d,&args)?;
 let changed=sqlx::query("UPDATE approval_requests SET status='approved',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending' AND params_hash=?").bind(&approval_id).bind(&expected).execute(&db.pool).await?;
 if changed.rows_affected()!=1{return Err(AppError::Validation("Cette approbation a déjà été consommée.".into()))}
 let out=tokio::time::timeout(std::time::Duration::from_secs(p.get::<i64,_>("timeout_secs").max(1) as u64).min(std::time::Duration::from_millis(d.timeout_ms)),crate::tools::execute_tool(&tool,&args,&ctx)).await.map_err(|_|AppError::Validation("Timeout de l'outil.".into()))??;
 if let Some(id)=execution {sqlx::query("UPDATE tool_executions SET status='succeeded',result=?,duration_ms=?,finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),error=NULL WHERE id=?").bind(out.value.to_string()).bind(out.duration_ms as i64).bind(id).execute(&db.pool).await?;}
 audit::record(&db.pool,"security.approval_approved",Outcome::Success,Some(&agent),json!({"approvalId":approval_id,"tool":tool,"paramsHash":expected})).await?;
 Ok(out.value)
}
#[tauri::command]
pub async fn security_reject(approval_id:String,db:State<'_,Database>)->AppResult<()> {
 let r=sqlx::query("UPDATE approval_requests SET status='rejected',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending'").bind(&approval_id).execute(&db.pool).await?;
 if r.rows_affected()==0{return Err(AppError::NotFound("Approbation déjà traitée ou introuvable.".into()))}
 sqlx::query("UPDATE tool_executions SET status='rejected',finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=(SELECT tool_execution_id FROM approval_requests WHERE id=?)").bind(&approval_id).execute(&db.pool).await?;
 audit::record(&db.pool,"security.approval_rejected",Outcome::Denied,None,json!({"approvalId":approval_id})).await
}
#[tauri::command]
pub async fn security_revoke_permissions(approval_id:String,db:State<'_,Database>)->AppResult<()> {
 let row=sqlx::query("SELECT agent_id,tool_id FROM approval_requests WHERE id=? AND status='pending'").bind(&approval_id).fetch_optional(&db.pool).await?.ok_or_else(||AppError::NotFound("Approbation introuvable.".into()))?;
 let agent:String=row.get("agent_id");let tool:String=row.get("tool_id");
 sqlx::query("UPDATE agent_tools SET policy='denied',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE agent_id=? AND tool_id=?").bind(&agent).bind(&tool).execute(&db.pool).await?;
 sqlx::query("UPDATE approval_requests SET status='revoked',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE agent_id=? AND tool_id=? AND status='pending'").bind(&agent).bind(&tool).execute(&db.pool).await?;
 audit::record(&db.pool,"security.permissions_revoked",Outcome::Denied,Some(&agent),json!({"tool":tool})).await
}
#[tauri::command]
pub async fn security_activity(agent_id:Option<String>,from_date:Option<String>,to_date:Option<String>,event_type:Option<String>,risk_level:Option<String>,outcome:Option<String>,limit:Option<i64>,db:State<'_,Database>)->AppResult<Vec<Value>> {
 let rows=sqlx::query("SELECT id,ts,agent_id,COALESCE(run_id,json_extract(metadata,'$.runId')) AS run_id,event_type,outcome,risk_level,metadata FROM audit_logs WHERE (? IS NULL OR agent_id=?) AND (? IS NULL OR ts>=?) AND (? IS NULL OR ts<=?) AND (? IS NULL OR event_type=?) AND (? IS NULL OR risk_level=?) AND (? IS NULL OR outcome=?) ORDER BY ts DESC LIMIT ?")
 .bind(&agent_id).bind(&agent_id).bind(&from_date).bind(&from_date).bind(&to_date).bind(&to_date).bind(&event_type).bind(&event_type).bind(&risk_level).bind(&risk_level).bind(&outcome).bind(&outcome).bind(limit.unwrap_or(200).clamp(1,1000)).fetch_all(&db.pool).await?;
 Ok(rows.into_iter().map(|r|json!({"id":r.get::<String,_>("id"),"timestamp":r.get::<String,_>("ts"),"agentId":r.get::<Option<String>,_>("agent_id"),"runId":r.get::<Option<String>,_>("run_id"),"eventType":r.get::<String,_>("event_type"),"outcome":r.get::<String,_>("outcome"),"riskLevel":r.get::<Option<String>,_>("risk_level"),"metadata":serde_json::from_str::<Value>(r.get::<String,_>("metadata").as_str()).unwrap_or(Value::Null)})).collect())
}
#[tauri::command]
pub async fn security_run_timeline(run_id:String,db:State<'_,Database>)->AppResult<Vec<Value>> {
 let rows=sqlx::query("SELECT id,seq,role,content,tool_calls,tool_call_id,created_at FROM agent_messages WHERE run_id=? ORDER BY seq").bind(&run_id).fetch_all(&db.pool).await?;
 Ok(rows.into_iter().map(|r|json!({"id":r.get::<String,_>("id"),"sequence":r.get::<i64,_>("seq"),"role":r.get::<String,_>("role"),"content":r.get::<String,_>("content"),"toolCalls":r.get::<Option<String>,_>("tool_calls"),"toolCallId":r.get::<Option<String>,_>("tool_call_id"),"timestamp":r.get::<String,_>("created_at")})).collect())
}
#[tauri::command]
pub async fn security_stop_all(state:State<'_,AgentsState>,db:State<'_,Database>)->AppResult<u32> {
 let runs:Vec<String>=state.runs.lock().map_err(|_|AppError::Validation("État runtime indisponible.".into()))?.iter().map(|(id,c)|{c.cancel.cancel();id.clone()}).collect();
 for id in &runs {sqlx::query("UPDATE agent_runs SET status='cancelled',error='STOP ALL',finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('running','paused','awaiting_approval')").bind(id).execute(&db.pool).await?;}
 audit::record(&db.pool,"security.stop_all",Outcome::Denied,None,json!({"runsCancelled":runs.len()})).await?;
 Ok(runs.len() as u32)
}

#[cfg(test)]
mod tests {
    use super::action_hash;

    #[test]
    fn approval_hash_is_stable_and_bound_to_tool_and_parameters() {
        let first = action_hash("file_reader", r#"{"path":"C:\\safe\\file.txt"}"#);
        assert_eq!(first, action_hash("file_reader", r#"{"path":"C:\\safe\\file.txt"}"#));
        assert_ne!(first, action_hash("file_writer", r#"{"path":"C:\\safe\\file.txt"}"#));
        assert_ne!(first, action_hash("file_reader", r#"{"path":"C:\\safe\\other.txt"}"#));
        assert_eq!(first.len(), 64);
    }
}
