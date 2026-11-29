pub mod commands;
pub mod core;
pub mod database;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Local (non-roaming) profile: a WAL database must not sync via roaming.
            let path = app.path().app_local_data_dir()?.join(database::DB_FILE_NAME);
            let db = tauri::async_runtime::block_on(database::init(path))?;
            app.manage(db);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![commands::system::get_system_status])
        .run(tauri::generate_context!())
        .expect("error while running Leanna");
}
