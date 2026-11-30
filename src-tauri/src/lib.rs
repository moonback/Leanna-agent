pub mod audit;
pub mod commands;
pub mod core;
pub mod database;
pub mod openrouter;
pub mod security;
pub mod tools;
pub mod orchestrator;
use tauri::Manager;
use commands::{agents as ag, openrouter as or, tools as tl, security as sec, memory as mem, monitor as mon, settings as set, teams as tm, search as sr, skills as sk, orchestrator as orch, orchestration_intelligence as oi, agent_chat as ac};
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
 tauri::Builder::default().setup(|app| {
  let path=app.path().app_local_data_dir()?.join(database::DB_FILE_NAME);
  let db=tauri::async_runtime::block_on(database::initialize_for_startup(path))?;
  app.manage(db);
  let client=openrouter::OpenRouterClient::new(openrouter::client::DEFAULT_BASE_URL)?;
  app.manage(or::OpenRouterState::new(client));
  app.manage(ag::AgentsState::default());
  Ok(())
 }).invoke_handler(tauri::generate_handler![
  commands::system::get_system_status,commands::system::get_usage_summary,commands::system::get_dashboard_summary,
  or::openrouter_get_status,or::openrouter_save_api_key,or::openrouter_delete_api_key,
  or::openrouter_test_connection,or::openrouter_list_models,or::models_set_favorite,
  or::models_set_default,or::openrouter_chat,or::openrouter_cancel_chat,ac::leanna_agent_chat,
  ag::agents_list,ag::agents_create,ag::agents_update,ag::agents_duplicate,ag::agents_delete,
  ag::agents_run,ag::agents_pause,ag::agents_resume,ag::agents_stop,ag::agents_history,
  ag::agents_schedule_create,ag::agents_schedule_list,ag::agents_schedule_claim_due,ag::agents_schedule_finish,ag::agents_schedule_cancel,ag::agents_schedule_recover,
  tm::teams_list,tm::teams_create,tm::teams_delete,
  tl::tools_list,tl::tools_set_registry_enabled,tl::tools_set_agent_enabled,tl::tools_get_permissions,tl::tools_set_permissions,tl::tools_select_folder,tl::tools_explorer_list,tl::tools_explorer_preview,
  orch::orchestrator_create_plan,orch::orchestrator_get_plan,orch::orchestrator_ready_tasks,orch::orchestrator_update_task,orch::orchestrator_start,
  oi::orchestrator_propose_revision,oi::orchestrator_apply_revision,oi::orchestrator_set_verification_criteria,oi::orchestrator_verify_task,
  sec::security_pending_approvals,sec::security_approve_once,sec::security_reject,sec::security_revoke_permissions,sec::security_activity,sec::security_run_timeline,sec::security_stop_all,
  mem::memory_list,mem::memory_search,mem::memory_create,mem::memory_update,mem::memory_delete,
  sr::global_search,
  sk::skills_list,sk::skills_get,sk::skills_read_resource,sk::skills_import,sk::skills_import_zip,sk::skills_import_github,sk::skills_create,sk::skills_delete,sk::skills_set_enabled,sk::skills_set_permissions,sk::skills_history,sk::skills_check_updates,sk::skills_update,sk::skills_check_package_dependencies,sk::skills_install_package_dependencies,sk::skills_reviews,sk::skills_save_review,
  mon::monitor_snapshot,mon::monitor_usage,
  set::settings_get,set::settings_set,set::gemini_live_status,set::gemini_live_save_api_key,set::gemini_live_create_token,set::database_backup_create,set::database_backup_list
 ]).run(tauri::generate_context!()).expect("error while running Leanna");
}
