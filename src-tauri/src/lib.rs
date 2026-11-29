pub mod audit;
pub mod commands;
pub mod core;
pub mod database;
pub mod openrouter;
pub mod security;

use tauri::Manager;

use commands::openrouter as or;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Local (non-roaming) profile: a WAL database must not sync via roaming.
            let path = app.path().app_local_data_dir()?.join(database::DB_FILE_NAME);
            let db = tauri::async_runtime::block_on(database::init(path))?;
            app.manage(db);
            let client = openrouter::OpenRouterClient::new(openrouter::client::DEFAULT_BASE_URL)?;
            app.manage(or::OpenRouterState::new(client));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::system::get_system_status,
            commands::system::get_usage_summary,
            or::openrouter_get_status,
            or::openrouter_save_api_key,
            or::openrouter_delete_api_key,
            or::openrouter_test_connection,
            or::openrouter_list_models,
            or::models_set_favorite,
            or::models_set_default,
            or::openrouter_chat,
            or::openrouter_cancel_chat,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Leanna");
}
