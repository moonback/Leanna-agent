//! Hybrid orchestration primitives: dependency-ready work can run concurrently while
//! dependency chains remain ordered. Task execution is delegated to the existing agent runtime.
use std::collections::{HashMap,HashSet};
use crate::core::error::{AppError,AppResult};

#[derive(Debug,Clone)]
pub struct PlannedTask { pub id:String, pub depends_on:Vec<String> }

/// Reject missing dependencies and cycles before a plan is persisted.
pub fn validate_dag(tasks:&[PlannedTask])->AppResult<()> {
    let ids:HashSet<&str>=tasks.iter().map(|t|t.id.as_str()).collect();
    if ids.len()!=tasks.len(){return Err(AppError::Validation("Identifiants de tâches dupliqués.".into()))}
    let mut edges=HashMap::<&str,Vec<&str>>::new();
    for task in tasks {
        for dep in &task.depends_on {
            if !ids.contains(dep.as_str()){return Err(AppError::Validation(format!("Dépendance inconnue : {dep}.")))}
            if dep==&task.id{return Err(AppError::Validation("Une tâche ne peut pas dépendre d'elle-même.".into()))}
            edges.entry(task.id.as_str()).or_default().push(dep.as_str());
        }
    }
    fn visit<'a>(id:&'a str,edges:&HashMap<&'a str,Vec<&'a str>>,active:&mut HashSet<&'a str>,done:&mut HashSet<&'a str>)->bool {
        if done.contains(id){return true}
        if !active.insert(id){return false}
        if let Some(deps)=edges.get(id){for dep in deps{if !visit(dep,edges,active,done){return false}}}
        active.remove(id);done.insert(id);true
    }
    let mut active=HashSet::new();let mut done=HashSet::new();
    for id in ids {if !visit(id,&edges,&mut active,&mut done){return Err(AppError::Validation("Cycle détecté dans les dépendances.".into()))}}
    Ok(())
}

#[cfg(test)]
mod tests {
 use super::*;
 #[test] fn accepts_dependency_chain_and_fan_out(){
  assert!(validate_dag(&[PlannedTask{id:"a".into(),depends_on:vec![]},PlannedTask{id:"b".into(),depends_on:vec!["a".into()]},PlannedTask{id:"c".into(),depends_on:vec!["a".into()]}]).is_ok());
 }
 #[test] fn rejects_cycles_and_missing_dependencies(){
  assert!(validate_dag(&[PlannedTask{id:"a".into(),depends_on:vec!["b".into()]},PlannedTask{id:"b".into(),depends_on:vec!["a".into()]}]).is_err());
  assert!(validate_dag(&[PlannedTask{id:"a".into(),depends_on:vec!["missing".into()]}]).is_err());
 }
}
