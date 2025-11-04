use crate::cli::CliManager;
use crate::models::{Branch, ConversationTree, File, FileReference, Message, Session, SessionData};
use crate::storage::Storage;
use crate::watcher::FileWatcher;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::State;
use tokio::sync::Mutex;

pub struct AppState {
    pub storage: Storage,
    pub cli_manager: Arc<Mutex<CliManager>>,
    pub file_watcher: Arc<Mutex<Option<FileWatcher>>>,
}

// Helper function to generate branch descriptions using Claude Haiku
async fn generate_branch_description(
    storage: Storage,
    session_id: String,
    branch_id: String,
    parent_message_id: String,
) -> Result<(), String> {
    println!("[BranchDescription] Generating description for branch {}", branch_id);

    // Get the parent message to use as context
    let messages = storage
        .get_branch_messages(&session_id, &branch_id)
        .map_err(|e| format!("Failed to get branch messages: {}", e))?;

    let parent_message = messages
        .iter()
        .find(|m| m.id == parent_message_id)
        .ok_or_else(|| "Parent message not found".to_string())?;

    // Truncate message content to avoid token limits (max 200 chars)
    let content_preview: String = parent_message
        .content
        .chars()
        .take(200)
        .collect();

    let prompt = format!(
        "Summarize this conversation message in 5-8 words (no quotes, no punctuation at end): {}",
        content_preview
    );

    // Spawn Claude CLI with Haiku model
    let mut child = tokio::process::Command::new("claude")
        .arg("--model")
        .arg("claude-haiku-4-5")
        .arg("--permission-mode")
        .arg("acceptEdits")
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn claude CLI: {}", e))?;

    // Write prompt to stdin
    if let Some(mut stdin) = child.stdin.take() {
        use tokio::io::AsyncWriteExt;
        stdin
            .write_all(prompt.as_bytes())
            .await
            .map_err(|e| format!("Failed to write to stdin: {}", e))?;
        stdin
            .write_all(b"\n")
            .await
            .map_err(|e| format!("Failed to write newline: {}", e))?;
        drop(stdin); // Close stdin
    }

    // Read the response from stdout
    let output = child
        .wait_with_output()
        .await
        .map_err(|e| format!("Failed to wait for CLI: {}", e))?;

    let description = String::from_utf8_lossy(&output.stdout)
        .trim()
        .to_string();

    // Limit to 100 characters max
    let description = if description.len() > 100 {
        description.chars().take(100).collect::<String>() + "..."
    } else {
        description
    };

    println!("[BranchDescription] Generated: \"{}\"", description);

    // Update the branch with the description
    let mut data = storage
        .load_session(&session_id)
        .map_err(|e| format!("Failed to load session: {}", e))?;

    if let Some(branch) = data.branches.iter_mut().find(|b| b.id == branch_id) {
        branch.description = Some(description);
        storage
            .save_session(&data)
            .map_err(|e| format!("Failed to save branch description: {}", e))?;
        println!("[BranchDescription] ✓ Description saved successfully");
    }

    Ok(())
}

// Session Commands

#[tauri::command]
pub async fn create_session(state: State<'_, AppState>) -> Result<Session, String> {
    let session_id = uuid::Uuid::new_v4().to_string();
    let mut data = SessionData::new(session_id.clone());

    // Create workspace directory
    let app_data_path = std::path::PathBuf::from(state.storage.get_app_data_path());
    let workspace_path = app_data_path.join("workspaces").join(&session_id);

    std::fs::create_dir_all(&workspace_path)
        .map_err(|e| format!("Failed to create workspace directory: {}", e))?;

    // Create document.md file
    let document_path = workspace_path.join("document.md");
    std::fs::write(&document_path, "")
        .map_err(|e| format!("Failed to create document.md: {}", e))?;

    // Create File struct for document.md
    let file_id = uuid::Uuid::new_v4().to_string();
    let file = File {
        id: file_id.clone(),
        session_id: session_id.clone(),
        path: Some(document_path.to_string_lossy().to_string()),
        content: String::new(),
        is_primary: true,
        order: 0,
    };

    // Add file to session data
    data.files.push(file);
    data.session.primary_file_id = Some(file_id);
    data.session.workspace_path = Some(workspace_path.to_string_lossy().to_string());

    state
        .storage
        .save_session(&data)
        .map_err(|e| format!("Failed to create session: {}", e))?;

    Ok(data.session)
}

#[tauri::command]
pub async fn get_session(session_id: String, state: State<'_, AppState>) -> Result<Session, String> {
    let data = state
        .storage
        .load_session(&session_id)
        .map_err(|e| format!("SessionNotFound: {}", e))?;

    Ok(data.session)
}

#[tauri::command]
pub async fn list_sessions(state: State<'_, AppState>) -> Result<Vec<Session>, String> {
    state
        .storage
        .list_sessions()
        .map_err(|e| format!("Failed to list sessions: {}", e))
}

#[tauri::command]
pub async fn list_archived_sessions(state: State<'_, AppState>) -> Result<Vec<Session>, String> {
    state
        .storage
        .list_archived_sessions()
        .map_err(|e| format!("Failed to list archived sessions: {}", e))
}

#[tauri::command]
pub async fn delete_session(session_id: String, state: State<'_, AppState>) -> Result<(), String> {
    state
        .storage
        .archive_session(&session_id)
        .map_err(|e| format!("Failed to delete session: {}", e))
}

#[tauri::command]
pub async fn restore_session(session_id: String, state: State<'_, AppState>) -> Result<(), String> {
    state
        .storage
        .restore_session(&session_id)
        .map_err(|e| format!("Failed to restore session: {}", e))
}

#[tauri::command]
pub async fn update_session_timestamp(
    session_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .storage
        .update_session_timestamp(&session_id)
        .map_err(|e| format!("Failed to update session timestamp: {}", e))
}

// File Commands

#[tauri::command]
pub async fn add_file_to_session(
    session_id: String,
    path: Option<String>,
    state: State<'_, AppState>,
) -> Result<File, String> {
    let file_id = uuid::Uuid::new_v4().to_string();

    // Load file content if path is provided
    let content = if let Some(ref p) = path {
        std::fs::read_to_string(p).map_err(|e| format!("IOError: Failed to read file: {}", e))?
    } else {
        String::new()
    };

    // Get current file count for ordering
    let files = state
        .storage
        .get_files(&session_id)
        .map_err(|e| format!("Failed to get files: {}", e))?;

    let file = File {
        id: file_id,
        session_id: session_id.clone(),
        path,
        content,
        is_primary: files.is_empty(), // First file is primary
        order: files.len(),
    };

    state
        .storage
        .add_file(&session_id, file.clone())
        .map_err(|e| format!("Failed to add file: {}", e))?;

    // If this is the first file, set it as primary
    if files.is_empty() {
        let _ = state.storage.set_primary_file(&session_id, &file.id);
    }

    Ok(file)
}

#[tauri::command]
pub async fn remove_file_from_session(
    session_id: String,
    file_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .storage
        .remove_file(&session_id, &file_id)
        .map_err(|e| format!("Failed to remove file: {}", e))
}

#[tauri::command]
pub async fn get_session_files(
    session_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<File>, String> {
    state
        .storage
        .get_files(&session_id)
        .map_err(|e| format!("Failed to get session files: {}", e))
}

#[tauri::command]
pub async fn update_file_content(
    file_id: String,
    content: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    // Find which session this file belongs to
    let sessions = state
        .storage
        .list_sessions()
        .map_err(|e| format!("Failed to list sessions: {}", e))?;

    for session in sessions {
        if let Ok(files) = state.storage.get_files(&session.id) {
            if files.iter().any(|f| f.id == file_id) {
                return state
                    .storage
                    .update_file_content(&session.id, &file_id, content)
                    .map_err(|e| format!("Failed to update file content: {}", e));
            }
        }
    }

    Err("FileNotFound".to_string())
}

#[tauri::command]
pub async fn save_file_to_disk(
    file_id: String,
    path: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    // Find which session this file belongs to
    let sessions = state
        .storage
        .list_sessions()
        .map_err(|e| format!("Failed to list sessions: {}", e))?;

    for session in sessions {
        if let Ok(file) = state.storage.get_file(&session.id, &file_id) {
            // Write file to disk
            std::fs::write(&path, &file.content)
                .map_err(|e| format!("IOError: Failed to write file: {}", e))?;

            // Update file path in storage
            let mut updated_file = file;
            updated_file.path = Some(path);
            state
                .storage
                .remove_file(&session.id, &file_id)
                .map_err(|e| format!("Failed to update file: {}", e))?;
            state
                .storage
                .add_file(&session.id, updated_file)
                .map_err(|e| format!("Failed to update file: {}", e))?;

            return Ok(());
        }
    }

    Err("FileNotFound".to_string())
}

#[tauri::command]
pub async fn load_file_from_disk(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| format!("IOError: Failed to read file: {}", e))
}

#[tauri::command]
pub async fn sync_file_from_disk(
    session_id: String,
    file_id: String,
    file_path: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    // Read file content from disk
    let content = std::fs::read_to_string(&file_path)
        .map_err(|e| format!("Failed to read file from disk: {}", e))?;

    // Update the file content in storage
    state
        .storage
        .update_file_content(&session_id, &file_id, content)
        .map_err(|e| format!("Failed to update file content: {}", e))
}

#[tauri::command]
pub async fn set_primary_file(
    session_id: String,
    file_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .storage
        .set_primary_file(&session_id, &file_id)
        .map_err(|e| format!("Failed to set primary file: {}", e))
}

#[tauri::command]
pub async fn reorder_files(
    session_id: String,
    file_ids: Vec<String>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .storage
        .reorder_files(&session_id, file_ids)
        .map_err(|e| format!("Failed to reorder files: {}", e))
}

// Message Commands

#[tauri::command]
pub async fn send_message(
    session_id: String,
    branch_id: String,
    content: String,
    file_references: Vec<FileReference>,
    state: State<'_, AppState>,
) -> Result<Message, String> {
    let now = chrono::Utc::now().timestamp_millis();
    let message_id = uuid::Uuid::new_v4().to_string();

    // Get the last message in the branch to set parent
    let messages = state
        .storage
        .get_branch_messages(&session_id, &branch_id)
        .map_err(|e| format!("Failed to get branch messages: {}", e))?;

    let parent_message_id = messages.last().map(|m| m.id.clone());

    // Create user message
    let user_message = Message {
        id: message_id.clone(),
        branch_id: branch_id.clone(),
        role: "user".to_string(),
        content: content.clone(),
        timestamp: now,
        parent_message_id,
        file_references,
        is_error: false,
    };

    // Save user message
    state
        .storage
        .add_message(&session_id, user_message.clone())
        .map_err(|e| format!("Failed to add message: {}", e))?;

    // Update session timestamp
    state
        .storage
        .update_session_timestamp(&session_id)
        .map_err(|e| format!("Failed to update session timestamp: {}", e))?;

    // Create assistant message placeholder
    let assistant_message_id = uuid::Uuid::new_v4().to_string();
    let assistant_message = Message {
        id: assistant_message_id.clone(),
        branch_id: branch_id.clone(),
        role: "assistant".to_string(),
        content: String::new(),
        timestamp: now + 1,
        parent_message_id: Some(message_id.clone()),
        file_references: Vec::new(),
        is_error: false,
    };

    state
        .storage
        .add_message(&session_id, assistant_message)
        .map_err(|e| format!("Failed to add assistant message: {}", e))?;

    // Get working directory from primary file if available
    let files = state
        .storage
        .get_files(&session_id)
        .map_err(|e| format!("Failed to get files: {}", e))?;

    let working_dir = files
        .iter()
        .find(|f| f.is_primary)
        .and_then(|f| f.path.as_ref())
        .and_then(|p| {
            std::path::Path::new(p)
                .parent()
                .map(|p| p.to_string_lossy().to_string())
        });

    // Expand file references with line ranges
    let mut expanded_content = String::new();
    if !file_references.is_empty() {
        for file_ref in &file_references {
            // Only expand references with line ranges
            if let (Some(line_start), Some(line_end)) = (file_ref.line_start, file_ref.line_end) {
                // Find the file
                if let Some(file) = files.iter().find(|f| f.id == file_ref.file_id) {
                    // Extract the specified lines
                    let lines: Vec<&str> = file.content.lines().collect();
                    let start_idx = (line_start as usize).saturating_sub(1);
                    let end_idx = (line_end as usize).min(lines.len());

                    if start_idx < lines.len() {
                        let selected_lines = &lines[start_idx..end_idx];
                        let file_name = file.path.as_ref()
                            .and_then(|p| std::path::Path::new(p).file_name())
                            .and_then(|n| n.to_str())
                            .unwrap_or("untitled");

                        // Format the reference
                        expanded_content.push_str(&format!(
                            "\n[Reference: {} lines {}-{}]\n",
                            file_name, line_start, line_end
                        ));
                        expanded_content.push_str(&selected_lines.join("\n"));
                        expanded_content.push_str("\n\n");
                    }
                }
            }
        }
    }

    // Build conversation history from all messages in this branch
    let all_messages = state
        .storage
        .get_branch_messages(&session_id, &branch_id)
        .map_err(|e| format!("Failed to get branch messages: {}", e))?;

    // Format as conversation history for Claude CLI
    let mut conversation_history = String::new();
    for msg in all_messages {
        if msg.role == "user" {
            conversation_history.push_str(&msg.content);
            conversation_history.push('\n');
        }
        // Skip assistant messages in the history sent to CLI
        // Claude CLI will generate the assistant response
    }
    // Add expanded references and the current user message
    if !expanded_content.is_empty() {
        conversation_history.push_str(&expanded_content);
    }
    conversation_history.push_str(&content);

    // Spawn CLI interaction
    let cli_manager = state.cli_manager.lock().await;
    cli_manager
        .send_message(assistant_message_id, conversation_history, working_dir)
        .await
        .map_err(|e| format!("CLIError: {}", e))?;

    Ok(user_message)
}

#[tauri::command]
pub async fn get_branch_messages(
    branch_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<Message>, String> {
    // Find which session this branch belongs to
    let sessions = state
        .storage
        .list_sessions()
        .map_err(|e| format!("Failed to list sessions: {}", e))?;

    for session in sessions {
        if let Ok(data) = state.storage.load_session(&session.id) {
            if data.branches.iter().any(|b| b.id == branch_id) {
                return state
                    .storage
                    .get_branch_messages(&session.id, &branch_id)
                    .map_err(|e| format!("Failed to get branch messages: {}", e));
            }
        }
    }

    Err("BranchNotFound".to_string())
}

#[tauri::command]
pub async fn update_message_content(
    session_id: String,
    message_id: String,
    content: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .storage
        .update_message(&session_id, &message_id, content)
        .map_err(|e| format!("Failed to update message: {}", e))
}

#[tauri::command]
pub async fn retry_last_message(
    branch_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    // Find which session this branch belongs to
    let sessions = state
        .storage
        .list_sessions()
        .map_err(|e| format!("Failed to list sessions: {}", e))?;

    for session in sessions {
        if let Ok(messages) = state.storage.get_branch_messages(&session.id, &branch_id) {
            // Find last user message
            if let Some(last_user_msg) = messages.iter().rev().find(|m| m.role == "user") {
                // Get working directory
                let files = state
                    .storage
                    .get_files(&session.id)
                    .map_err(|e| format!("Failed to get files: {}", e))?;

                let working_dir = files
                    .iter()
                    .find(|f| f.is_primary)
                    .and_then(|f| f.path.as_ref())
                    .and_then(|p| {
                        std::path::Path::new(p)
                            .parent()
                            .map(|p| p.to_string_lossy().to_string())
                    });

                // Create new assistant message
                let assistant_message_id = uuid::Uuid::new_v4().to_string();
                let assistant_message = Message {
                    id: assistant_message_id.clone(),
                    branch_id: branch_id.clone(),
                    role: "assistant".to_string(),
                    content: String::new(),
                    timestamp: chrono::Utc::now().timestamp(),
                    parent_message_id: Some(last_user_msg.id.clone()),
                    file_references: Vec::new(),
                    is_error: false,
                };

                state
                    .storage
                    .add_message(&session.id, assistant_message)
                    .map_err(|e| format!("Failed to add assistant message: {}", e))?;

                // Build conversation history from all messages in this branch
                let mut conversation_history = String::new();
                for msg in &messages {
                    if msg.role == "user" {
                        conversation_history.push_str(&msg.content);
                        conversation_history.push('\n');
                    }
                }

                // Spawn CLI interaction
                let cli_manager = state.cli_manager.lock().await;
                cli_manager
                    .send_message(assistant_message_id, conversation_history, working_dir)
                    .await
                    .map_err(|e| format!("CLIError: {}", e))?;

                return Ok(());
            }
        }
    }

    Err("BranchNotFound or no user message found".to_string())
}

#[tauri::command]
pub async fn stop_generation(state: State<'_, AppState>) -> Result<(), String> {
    let cli_manager = state.cli_manager.lock().await;
    cli_manager
        .stop()
        .await
        .map_err(|e| format!("Failed to stop generation: {}", e))
}

// Branch Commands

#[tauri::command]
pub async fn create_branch(
    session_id: String,
    parent_message_id: String,
    state: State<'_, AppState>,
) -> Result<Branch, String> {
    let branch_id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Utc::now().timestamp_millis();

    // Get current file states
    let files = state
        .storage
        .get_files(&session_id)
        .map_err(|e| format!("Failed to get files: {}", e))?;

    let mut file_states = HashMap::new();
    for file in files {
        file_states.insert(file.id.clone(), file.content.clone());
    }

    let branch = Branch {
        id: branch_id.clone(),
        session_id: session_id.clone(),
        parent_message_id: Some(parent_message_id.clone()),
        created_at: now,
        file_states,
        description: None, // Will be generated in background
    };

    state
        .storage
        .add_branch(&session_id, branch.clone())
        .map_err(|e| format!("Failed to create branch: {}", e))?;

    // Update session's current branch
    state
        .storage
        .update_session_current_branch(&session_id, &branch_id)
        .map_err(|e| format!("Failed to update current branch: {}", e))?;

    // Generate branch description in background
    let storage = state.storage.clone();
    let session_id_clone = session_id.clone();
    let branch_id_clone = branch_id.clone();
    let parent_message_id_clone = parent_message_id.clone();

    tokio::spawn(async move {
        if let Err(e) = generate_branch_description(
            storage,
            session_id_clone,
            branch_id_clone,
            parent_message_id_clone,
        )
        .await
        {
            eprintln!("[BranchDescription] Failed to generate description: {}", e);
        }
    });

    Ok(branch)
}

#[tauri::command]
pub async fn get_conversation_tree(
    session_id: String,
    state: State<'_, AppState>,
) -> Result<ConversationTree, String> {
    let data = state
        .storage
        .load_session(&session_id)
        .map_err(|e| format!("SessionNotFound: {}", e))?;

    Ok(ConversationTree {
        session_id: session_id.clone(),
        branches: data.branches,
        messages: data.messages,
    })
}

#[tauri::command]
pub async fn switch_branch(
    session_id: String,
    branch_id: String,
    keep_file_changes: bool,
    state: State<'_, AppState>,
) -> Result<(), String> {
    // Get current branch and files
    let current_files = state
        .storage
        .get_files(&session_id)
        .map_err(|e| format!("Failed to get files: {}", e))?;

    // Get target branch
    let target_branch = state
        .storage
        .get_branch(&session_id, &branch_id)
        .map_err(|e| format!("BranchNotFound: {}", e))?;

    if keep_file_changes {
        // Update current branch's file states
        let data = state
            .storage
            .load_session(&session_id)
            .map_err(|e| format!("SessionNotFound: {}", e))?;

        let mut current_file_states = HashMap::new();
        for file in &current_files {
            current_file_states.insert(file.id.clone(), file.content.clone());
        }

        state
            .storage
            .update_branch_file_states(
                &session_id,
                &data.session.current_branch_id,
                current_file_states,
            )
            .map_err(|e| format!("Failed to update branch file states: {}", e))?;
    }

    // Apply target branch's file states
    for (file_id, content) in target_branch.file_states {
        let _ = state
            .storage
            .update_file_content(&session_id, &file_id, content);
    }

    // Update session's current branch
    state
        .storage
        .update_session_current_branch(&session_id, &branch_id)
        .map_err(|e| format!("Failed to update current branch: {}", e))
}

#[tauri::command]
pub async fn get_branch_file_states(
    branch_id: String,
    state: State<'_, AppState>,
) -> Result<HashMap<String, String>, String> {
    // Find which session this branch belongs to
    let sessions = state
        .storage
        .list_sessions()
        .map_err(|e| format!("Failed to list sessions: {}", e))?;

    for session in sessions {
        if let Ok(branch) = state.storage.get_branch(&session.id, &branch_id) {
            return Ok(branch.file_states);
        }
    }

    Err("BranchNotFound".to_string())
}

#[tauri::command]
pub async fn update_branch_file_states(
    branch_id: String,
    file_states: HashMap<String, String>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    // Find which session this branch belongs to
    let sessions = state
        .storage
        .list_sessions()
        .map_err(|e| format!("Failed to list sessions: {}", e))?;

    for session in sessions {
        if let Ok(_) = state.storage.get_branch(&session.id, &branch_id) {
            return state
                .storage
                .update_branch_file_states(&session.id, &branch_id, file_states)
                .map_err(|e| format!("Failed to update branch file states: {}", e));
        }
    }

    Err("BranchNotFound".to_string())
}

// Utility Commands

#[tauri::command]
pub async fn get_app_data_path(state: State<'_, AppState>) -> Result<String, String> {
    Ok(state.storage.get_app_data_path())
}

#[tauri::command]
pub async fn open_file_dialog(
    title: String,
    _filters: Vec<HashMap<String, serde_json::Value>>,
    app_handle: tauri::AppHandle,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let file_path = app_handle
        .dialog()
        .file()
        .set_title(&title)
        .blocking_pick_file()
        .map(|f| match f {
            tauri_plugin_dialog::FilePath::Path(p) => p.to_string_lossy().to_string(),
            tauri_plugin_dialog::FilePath::Url(u) => u.to_string(),
        });

    Ok(file_path)
}

#[tauri::command]
pub async fn save_file_dialog(
    title: String,
    default_name: String,
    _filters: Vec<HashMap<String, serde_json::Value>>,
    app_handle: tauri::AppHandle,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let file_path = app_handle
        .dialog()
        .file()
        .set_title(&title)
        .set_file_name(&default_name)
        .blocking_save_file()
        .map(|f| match f {
            tauri_plugin_dialog::FilePath::Path(p) => p.to_string_lossy().to_string(),
            tauri_plugin_dialog::FilePath::Url(u) => u.to_string(),
        });

    Ok(file_path)
}

#[tauri::command]
pub async fn start_file_watcher(
    workspace_path: String,
    state: State<'_, AppState>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    println!("[FileWatcher] Starting file watcher for: {}", workspace_path);

    // Stop any existing watcher first
    {
        let mut watcher_guard = state.file_watcher.lock().await;
        if watcher_guard.is_some() {
            println!("[FileWatcher] Stopping existing watcher");
            *watcher_guard = None;
        }
    }

    // Create new watcher
    match FileWatcher::new(app_handle.clone(), PathBuf::from(&workspace_path)) {
        Ok(watcher) => {
            let mut watcher_guard = state.file_watcher.lock().await;
            *watcher_guard = Some(watcher);
            println!("[FileWatcher] ✓ File watcher started successfully");
            Ok(())
        }
        Err(e) => {
            eprintln!("[FileWatcher] ✗ Failed to start file watcher: {}", e);
            Err(format!("Failed to start file watcher: {}", e))
        }
    }
}
