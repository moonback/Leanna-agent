use std::{net::IpAddr, path::Path};
use serde::{Deserialize,Serialize};
use serde_json::{json,Value};
use sha2::{Digest,Sha256};
use crate::audit::{self,Outcome};
use tauri::State;
use crate::{core::error::{AppError,AppResult},database::Database,tools::{registry::{descriptor,registry,ToolDescriptor},ToolContext}};

#[derive(Debug,Clone,Serialize)]
#[serde(rename_all="camelCase")]
pub struct ToolView { pub descriptor:ToolDescriptor,pub global_enabled:bool,pub agent_enabled:bool,pub config:Value }
#[derive(Debug,Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct AgentToolPermissions {
 pub fs_read:bool,pub fs_write:bool,pub fs_create:bool,pub fs_modify:bool,pub fs_delete:bool,pub execute_enabled:bool,pub network_enabled:bool,pub allowed_dirs:Vec<String>,
 pub allowed_domains:Vec<String>,pub allowed_methods:Vec<String>,pub max_actions:u32,pub max_iterations:u32,pub timeout_secs:u32,pub budget_usd:f64,pub approval_mode:String,
}
impl Default for AgentToolPermissions {fn default()->Self{Self{fs_read:false,fs_write:false,fs_create:false,fs_modify:false,fs_delete:false,execute_enabled:false,network_enabled:false,allowed_dirs:vec![],allowed_domains:vec![],allowed_methods:vec!["GET".into()],max_actions:50,max_iterations:10,timeout_secs:300,budget_usd:1.0,approval_mode:"sensitive".into()}}}

pub(crate) fn requires_approval(mode:&str,risk:&str)->bool { mode=="manual" || (mode=="sensitive" && risk!="low") }

pub(crate) fn ensure_tool_execution_enabled(enabled:bool)->AppResult<()>{
 if !enabled{return Err(AppError::Validation("Permission d'exécution des outils refusée.".into()))}
 Ok(())
}
pub(crate) fn authorize_file_write_operation(operation:&str,exists:bool,can_create:bool,can_modify:bool)->AppResult<()>{
 match operation{
  "create" if exists=>Err(AppError::Validation("La création exige une destination inexistante.".into())),
  "create" if !can_create=>Err(AppError::Validation("Permission de création de fichiers refusée.".into())),
  "modify" if !exists=>Err(AppError::Validation("La modification exige un fichier existant.".into())),
  "modify" if !can_modify=>Err(AppError::Validation("Permission de modification de fichiers refusée.".into())),
  "create"|"modify"=>Ok(()),
  _=>Err(AppError::Validation("Opération de fichier invalide.".into()))
 }
}

#[tauri::command]
pub async fn tools_list(agent_id:Option<String>,db:State<'_,Database>)->AppResult<Vec<ToolView>>{
 let mut out=Vec::new();
 for d in registry(){
  let global:Option<i64>=sqlx::query_scalar("SELECT enabled FROM tool_registry WHERE tool_id=?").bind(d.id).fetch_optional(&db.pool).await?;
  let policy:Option<(String,String)>=if let Some(id)=agent_id.as_deref(){sqlx::query_as("SELECT policy,config FROM agent_tools WHERE agent_id=? AND tool_id=?").bind(id).bind(d.id).fetch_optional(&db.pool).await?}else{None};
  let config=policy.as_ref().and_then(|(_,c)|serde_json::from_str(c).ok()).unwrap_or_else(||json!({}));
  out.push(ToolView{descriptor:d,global_enabled:global.unwrap_or(0)!=0,agent_enabled:policy.as_ref().is_some_and(|(p,_)|p=="allowed"),config});
 } Ok(out)
}
#[tauri::command]
pub async fn tools_set_registry_enabled(tool_id:String,enabled:bool,db:State<'_,Database>)->AppResult<()>{
 if descriptor(&tool_id).is_none(){return Err(AppError::NotFound("Outil inconnu.".into()))}
 sqlx::query("INSERT INTO tool_registry(tool_id,enabled) VALUES(?,?) ON CONFLICT(tool_id) DO UPDATE SET enabled=excluded.enabled,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(tool_id).bind(enabled as i64).execute(&db.pool).await?;Ok(())
}
#[tauri::command]
pub async fn tools_set_agent_enabled(agent_id:String,tool_id:String,enabled:bool,db:State<'_,Database>)->AppResult<()>{
 if descriptor(&tool_id).is_none(){return Err(AppError::NotFound("Outil inconnu.".into()))}
 let exists:Option<String>=sqlx::query_scalar("SELECT id FROM agents WHERE id=?").bind(&agent_id).fetch_optional(&db.pool).await?;
 if exists.is_none(){return Err(AppError::NotFound("Agent introuvable.".into()))}
 sqlx::query("INSERT INTO agent_tools(agent_id,tool_id,policy) VALUES(?,?,?) ON CONFLICT(agent_id,tool_id) DO UPDATE SET policy=excluded.policy,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(agent_id).bind(tool_id).bind(if enabled{"allowed"}else{"denied"}).execute(&db.pool).await?;Ok(())
}
#[tauri::command]
pub async fn tools_get_permissions(agent_id:String,db:State<'_,Database>)->AppResult<AgentToolPermissions>{
 sqlx::query("INSERT OR IGNORE INTO agent_permissions(agent_id,approval_mode) VALUES(?,'sensitive')").bind(&agent_id).execute(&db.pool).await?;
 let row:Option<(i64,i64,i64,i64,i64,i64,String,i64,String,String,i64,i64,i64,f64,String)>=sqlx::query_as("SELECT fs_read,fs_write,fs_create,fs_modify,fs_delete,execute_enabled,allowed_dirs,network_enabled,allowed_domains,allowed_http_methods,max_actions,max_iterations,timeout_secs,budget_usd,approval_mode FROM agent_permissions WHERE agent_id=?").bind(agent_id).fetch_optional(&db.pool).await?;
 let Some((r,w,create,modify,del,execute,dirs,n,domains,methods,max,iters,timeout,budget,approval_mode))=row else{return Err(AppError::NotFound("Permissions de l'agent introuvables.".into()))};
 Ok(AgentToolPermissions{fs_read:r!=0,fs_write:w!=0,fs_create:create!=0,fs_modify:modify!=0,fs_delete:del!=0,execute_enabled:execute!=0,allowed_dirs:serde_json::from_str(&dirs).unwrap_or_default(),network_enabled:n!=0,allowed_domains:serde_json::from_str(&domains).unwrap_or_default(),allowed_methods:serde_json::from_str(&methods).unwrap_or_else(|_|vec!["GET".into()]),max_actions:max as u32,max_iterations:iters as u32,timeout_secs:timeout as u32,budget_usd:budget,approval_mode})
}
#[tauri::command]
pub async fn tools_set_permissions(agent_id:String,permissions:AgentToolPermissions,db:State<'_,Database>)->AppResult<()>{
 if permissions.max_actions==0||permissions.max_actions>1000||permissions.max_iterations==0||permissions.max_iterations>50||permissions.timeout_secs==0||permissions.timeout_secs>86400||!permissions.budget_usd.is_finite()||permissions.budget_usd<0.0||permissions.budget_usd>10000.0{return Err(AppError::Validation("La limite d'actions doit être comprise entre 1 et 1000.".into()))}
 if !["manual","sensitive","auto","deny"].contains(&permissions.approval_mode.as_str()){return Err(AppError::Validation("Mode d'approbation invalide.".into()))}
 if permissions.allowed_dirs.len()>50||permissions.allowed_domains.len()>100||permissions.allowed_methods.len()>5{return Err(AppError::Validation("Trop de dossiers, domaines ou méthodes autorisés.".into()))}
 let mut dirs=Vec::new();
 for d in &permissions.allowed_dirs {
  if d.len()>4096{return Err(AppError::Validation("Chemin autorisé trop long.".into()))}
  let p=Path::new(d);if !p.is_absolute()||!p.is_dir(){return Err(AppError::Validation("Chaque dossier autorisé doit être un dossier absolu existant.".into()))}
  crate::tools::executor::ensure_no_reparse(p)?;
  let canonical=std::fs::canonicalize(p)?;
  if canonical.components().any(|c|matches!(c,std::path::Component::ParentDir)){return Err(AppError::Validation("Dossier autorisé invalide.".into()))}
  dirs.push(canonical.to_string_lossy().to_string());
 }
 let mut domains=Vec::new();
 for domain in &permissions.allowed_domains {
  let raw=domain.trim();
  let wildcard=raw.starts_with("*.");
  let d=(if wildcard {raw.trim_start_matches("*.")} else {raw}).to_ascii_lowercase();
  if d.is_empty()||d.len()>253||d.contains('*')||d.contains('/')||d.contains(':')||d.contains('@')||d=="localhost"||d.ends_with(".localhost")||d.parse::<IpAddr>().is_ok()||!d.split('.').all(|label|!label.is_empty()&&label.len()<=63&&label.chars().all(|c|c.is_ascii_alphanumeric()||c=='-')&&!label.starts_with('-')&&!label.ends_with('-')){return Err(AppError::Validation("Domaine autorisé invalide : indiquez un nom DNS, sans schéma ni adresse IP.".into()))}
  let normalized=if wildcard{format!("*.{d}")}else{d};
  if !domains.contains(&normalized){domains.push(normalized)}
 }
 let mut methods=Vec::new();
 for method in &permissions.allowed_methods {let m=method.to_ascii_uppercase();if !["GET","POST","PUT","PATCH","DELETE"].contains(&m.as_str()){return Err(AppError::Validation("Méthode HTTP non prise en charge.".into()))}if !methods.contains(&m){methods.push(m)}}
 if methods.is_empty(){methods.push("GET".into())}
 let result=sqlx::query("UPDATE agent_permissions SET fs_read=?,fs_write=0,fs_create=?,fs_modify=?,fs_delete=?,execute_enabled=?,allowed_dirs=?,network_enabled=?,allowed_domains=?,allowed_http_methods=?,max_actions=?,max_iterations=?,timeout_secs=?,budget_usd=?,approval_mode=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE agent_id=?")
 .bind(permissions.fs_read as i64).bind(permissions.fs_create as i64).bind(permissions.fs_modify as i64).bind(permissions.fs_delete as i64).bind(permissions.execute_enabled as i64).bind(serde_json::to_string(&dirs).unwrap()).bind(permissions.network_enabled as i64).bind(serde_json::to_string(&domains).unwrap()).bind(serde_json::to_string(&methods).unwrap()).bind(permissions.max_actions as i64).bind(permissions.max_iterations as i64).bind(permissions.timeout_secs as i64).bind(permissions.budget_usd).bind(&permissions.approval_mode).bind(agent_id).execute(&db.pool).await?;
 if result.rows_affected()==0{return Err(AppError::NotFound("Agent introuvable.".into()))}Ok(())
}

/// The only route from model tool_calls to execution. Every call is validated, authorized,
/// quota-checked and persisted before the executor is entered.
pub async fn execute_agent_tool(pool:&sqlx::SqlitePool,agent_id:&str,run_id:&str,tool_id:&str,arguments:&Value)->AppResult<Value>{
 let d=descriptor(tool_id);
 let now=uuid::Uuid::new_v4().to_string();
 let args_text=serde_json::to_string(arguments).map_err(|_|AppError::Validation("Arguments invalides.".into()))?;
 sqlx::query("INSERT INTO tool_executions(id,run_id,tool_id,arguments,risk_level,status) VALUES(?,?,?,?,?,'pending')").bind(&now).bind(run_id).bind(tool_id).bind(&args_text).bind(d.as_ref().map(|x|x.risk_level).unwrap_or("high")).execute(pool).await?;
 let result=match d {Some(d)=>authorize_execute(pool,agent_id,run_id,&now,&d,arguments).await,None=>Err(AppError::NotFound("Outil inconnu.".into()))};
 match &result{
  Ok((value,duration))=>{sqlx::query("UPDATE tool_executions SET status='succeeded',result=?,duration_ms=?,finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(serde_json::to_string(value).unwrap_or_else(|_|"null".into())).bind(*duration as i64).bind(&now).execute(pool).await?;},
  Err(e)=>{
   let status:Option<String>=sqlx::query_scalar("SELECT status FROM tool_executions WHERE id=?").bind(&now).fetch_optional(pool).await?;
   if status.as_deref()==Some("awaiting_approval"){sqlx::query("UPDATE tool_executions SET error=? WHERE id=?").bind(e.to_string()).bind(&now).execute(pool).await?;}
   else{sqlx::query("UPDATE tool_executions SET status='denied',error=?,finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(e.to_string()).bind(&now).execute(pool).await?;}
  }
 }
 result.map(|(v,_)|v)
}
async fn authorize_execute(pool:&sqlx::SqlitePool,agent_id:&str,run_id:&str,execution_id:&str,d:&ToolDescriptor,args:&Value)->AppResult<(Value,u64)>{
 crate::tools::executor::validate_arguments(d,args)?;
 let globally_enabled:Option<i64>=sqlx::query_scalar("SELECT enabled FROM tool_registry WHERE tool_id=?").bind(d.id).fetch_optional(pool).await?;
 if globally_enabled.unwrap_or(0)==0{return Err(AppError::Validation("Outil désactivé dans le registre central.".into()))}
 let policy:Option<String>=sqlx::query_scalar("SELECT policy FROM agent_tools WHERE agent_id=? AND tool_id=?").bind(agent_id).bind(d.id).fetch_optional(pool).await?;
 if policy.as_deref()!=Some("allowed"){return Err(AppError::Validation("Outil non activé pour cet agent.".into()))}
 let p:Option<(i64,i64,i64,i64,i64,i64,String,i64,String,String,i64,i64,String)>=sqlx::query_as("SELECT fs_read,fs_write,fs_create,fs_modify,fs_delete,execute_enabled,allowed_dirs,network_enabled,allowed_domains,allowed_http_methods,max_actions,timeout_secs,approval_mode FROM agent_permissions WHERE agent_id=?").bind(agent_id).fetch_optional(pool).await?;
 let Some((read,_legacy_write,create,modify,delete,execute,dirs,network,domains,methods,max_actions,timeout,approval_mode))=p else{return Err(AppError::Validation("Permissions de l'agent introuvables.".into()))};
 if d.permissions.iter().any(|permission| *permission=="network") {
  let raw:Option<String>=sqlx::query_scalar("SELECT value FROM application_settings WHERE key='network.policy'").fetch_optional(pool).await?;
  if raw.as_deref().and_then(|v|serde_json::from_str::<String>(v).ok()).as_deref()==Some("disabled") {
   return Err(AppError::Validation("La politique réseau globale est désactivée.".into()));
  }
 }
 let count:i64=sqlx::query_scalar("SELECT COUNT(*) FROM tool_executions WHERE run_id=? AND id<>?").bind(run_id).bind(execution_id).fetch_one(pool).await?;
 if count>=max_actions{return Err(AppError::Validation("Limite d'actions de l'agent atteinte.".into()))}
 ensure_tool_execution_enabled(execute!=0)?;
 for permission in d.permissions {match *permission{
  "fs_read" if read==0=>return Err(AppError::Validation("Permission de lecture de fichiers refusée.".into())),
  "fs_write"=>{
   let raw=args.get("path").and_then(Value::as_str).ok_or_else(||AppError::Validation("Chemin de fichier manquant.".into()))?;
   let target=crate::tools::executor::safe_target(raw,&serde_json::from_str::<Vec<String>>(&dirs).unwrap_or_default(),true)?;
   let exists=target.exists();
   let op=args.get("operation").and_then(Value::as_str).unwrap_or(if exists{"modify"}else{"create"});
   authorize_file_write_operation(op,exists,create!=0,modify!=0)?;
  },
  "fs_delete" if delete==0=>return Err(AppError::Validation("Permission de suppression de fichiers refusée.".into())),
  "network" if network==0=>return Err(AppError::Validation("Permission réseau refusée.".into())),
  _=>{}
 }}
 let ctx=ToolContext{allowed_dirs:serde_json::from_str(&dirs).unwrap_or_default(),allowed_domains:serde_json::from_str(&domains).unwrap_or_default(),allowed_methods:serde_json::from_str(&methods).unwrap_or_else(|_|vec!["GET".into()])};
 if d.risk_level=="critical"{audit::record_with_risk(pool,"tool.critical_blocked",Outcome::Denied,Some(agent_id),Some("critical"),json!({"runId":run_id,"tool":d.id})).await?;return Err(AppError::Validation("Risque CRITICAL : refusé par défaut.".into()))}
 if approval_mode=="deny"{return Err(AppError::Validation("Les outils sont bloqués par le mode de sécurité de l'agent.".into()))}
 if requires_approval(&approval_mode,d.risk_level){
  sqlx::query("UPDATE tool_executions SET status='awaiting_approval',error='Approbation manuelle requise' WHERE id=?").bind(execution_id).execute(pool).await?;
  let canonical=serde_json::to_string(args).map_err(|_|AppError::Validation("Paramètres invalides.".into()))?;
  let mut hasher=Sha256::new();hasher.update(d.id.as_bytes());hasher.update(b"\n");hasher.update(canonical.as_bytes());let hash=format!("{:x}",hasher.finalize());
  let action=args.get("operation").and_then(Value::as_str).unwrap_or(d.name);
  let paths=args.get("path").and_then(Value::as_str).map(|p|vec![p]).unwrap_or_default();
  sqlx::query("INSERT INTO approval_requests(id,run_id,agent_id,tool_execution_id,tool_id,action,params,params_hash,affected_paths,risk_level,reason) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
   .bind(uuid::Uuid::new_v4().to_string()).bind(run_id).bind(agent_id).bind(execution_id).bind(d.id).bind(action).bind(&canonical).bind(hash).bind(serde_json::to_string(&paths).unwrap_or_else(|_|"[]".into())).bind(d.risk_level).bind("Approbation manuelle requise pour cette action précise").execute(pool).await?;
  audit::record_with_risk(pool,"tool.approval_requested",Outcome::Info,Some(agent_id),Some(d.risk_level),json!({"runId":run_id,"tool":d.id})).await?;
  return Err(AppError::Validation("Approbation manuelle requise ; l'outil n'a pas été exécuté.".into()))
 }
 sqlx::query("UPDATE tool_executions SET status='running' WHERE id=?").bind(execution_id).execute(pool).await?;
 let timeout_ms=d.timeout_ms.min((timeout.max(1) as u64)*1000);
 let out=tokio::time::timeout(std::time::Duration::from_millis(timeout_ms),crate::tools::execute_tool(d.id,args,&ctx)).await.map_err(|_|AppError::Validation("Délai maximal de l'outil dépassé.".into()))??;
 Ok((out.value,out.duration_ms))
}

#[tauri::command]
pub async fn tools_explorer_list(agent_id:String,path:String,db:State<'_,Database>)->AppResult<Value>{
 let row:Option<(i64,String)>=sqlx::query_as("SELECT fs_read,allowed_dirs FROM agent_permissions WHERE agent_id=?").bind(agent_id).fetch_optional(&db.pool).await?;
 let Some((read,dirs))=row else{return Err(AppError::NotFound("Permissions de l'agent introuvables.".into()))};
 if read==0{return Err(AppError::Validation("Permission de lecture de fichiers refusée.".into()))}
 crate::tools::executor::explorer_list(&path,&serde_json::from_str::<Vec<String>>(&dirs).unwrap_or_default())
}
#[tauri::command]
pub async fn tools_explorer_preview(agent_id:String,path:String,db:State<'_,Database>)->AppResult<Value>{
 let row:Option<(i64,String)>=sqlx::query_as("SELECT fs_read,allowed_dirs FROM agent_permissions WHERE agent_id=?").bind(agent_id).fetch_optional(&db.pool).await?;
 let Some((read,dirs))=row else{return Err(AppError::NotFound("Permissions de l'agent introuvables.".into()))};
 if read==0{return Err(AppError::Validation("Permission de lecture de fichiers refusée.".into()))}
 crate::tools::executor::explorer_preview(&path,&serde_json::from_str::<Vec<String>>(&dirs).unwrap_or_default())
}

/// Opens the native Windows folder picker. The PowerShell script is a fixed
/// application-owned string; no user input is ever passed to the shell.
#[tauri::command]
pub async fn tools_select_folder() -> AppResult<Option<String>> {
    #[cfg(windows)]
    {
        let script = r#"[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; $dialog = New-Object System.Windows.Forms.FolderBrowserDialog; $dialog.Description = 'Choisir un dossier à autoriser pour cet agent'; $dialog.ShowNewFolderButton = $false; if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Write($dialog.SelectedPath) }"#;
        use std::os::windows::process::CommandExt;
        let output = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-STA", "-Command", script])
            .creation_flags(0x08000000)
            .output()?;
        if !output.status.success() {
            return Err(AppError::Validation("Le sélecteur de dossiers n'a pas pu être ouvert.".into()));
        }
        let raw = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if raw.is_empty() { return Ok(None); }
        let path = Path::new(&raw);
        if !path.is_absolute() || !path.is_dir() {
            return Err(AppError::Validation("Le dossier sélectionné est invalide.".into()));
        }
        crate::tools::executor::ensure_no_reparse(path)?;
        let canonical = std::fs::canonicalize(path)?;
        Ok(Some(canonical.to_string_lossy().to_string()))
    }
    #[cfg(not(windows))]
    {
        Err(AppError::Validation("Le sélecteur natif est actuellement disponible uniquement sous Windows.".into()))
    }
}

#[cfg(test)]
mod operation_permission_tests {
 use super::*;
 #[test]
 fn sensitive_approval_only_prompts_for_non_low_risk_tools(){
  assert!(!requires_approval("sensitive","low"));
  assert!(requires_approval("sensitive","medium"));
  assert!(requires_approval("sensitive","high"));
  assert!(requires_approval("manual","low"));
  assert!(!requires_approval("auto","high"));
 }
 #[test]
 fn execution_is_denied_by_default(){
  assert!(ensure_tool_execution_enabled(false).is_err());
  assert!(ensure_tool_execution_enabled(true).is_ok());
 }
 #[test]
 fn create_and_modify_are_independent(){
  assert!(authorize_file_write_operation("create",false,true,false).is_ok());
  assert!(authorize_file_write_operation("create",false,false,true).is_err());
  assert!(authorize_file_write_operation("modify",true,false,true).is_ok());
  assert!(authorize_file_write_operation("modify",true,true,false).is_err());
 }
 #[test]
 fn write_operation_must_match_destination_state(){
  assert!(authorize_file_write_operation("create",true,true,true).is_err());
  assert!(authorize_file_write_operation("modify",false,true,true).is_err());
  assert!(authorize_file_write_operation("execute",false,true,true).is_err());
 }
}
