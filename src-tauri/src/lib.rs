mod cli;
mod commands;
mod models;
mod storage;
mod watcher;

use commands::AppState;
use std::sync::Arc;
use tauri::Manager;
use tokio::sync::Mutex;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let storage = storage::Storage::new(&app.handle())
                .expect("Failed to initialize storage");

            let cli_manager = Arc::new(Mutex::new(cli::CliManager::new(app.handle().clone())));
            let file_watcher = Arc::new(Mutex::new(None));

            app.manage(AppState {
                storage,
                cli_manager,
                file_watcher,
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Session commands
            commands::create_session,
            commands::get_session,
            commands::list_sessions,
            commands::list_archived_sessions,
            commands::delete_session,
            commands::restore_session,
            commands::update_session_timestamp,
            // File commands
            commands::add_file_to_session,
            commands::remove_file_from_session,
            commands::get_session_files,
            commands::update_file_content,
            commands::save_file_to_disk,
            commands::load_file_from_disk,
            commands::sync_file_from_disk,
            commands::set_primary_file,
            commands::reorder_files,
            // Message commands
            commands::send_message,
            commands::get_branch_messages,
            commands::update_message_content,
            commands::retry_last_message,
            commands::stop_generation,
            // Branch commands
            commands::create_branch,
            commands::get_conversation_tree,
            commands::switch_branch,
            commands::get_branch_file_states,
            commands::update_branch_file_states,
            // Utility commands
            commands::get_app_data_path,
            commands::open_file_dialog,
            commands::save_file_dialog,
            commands::start_file_watcher,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
