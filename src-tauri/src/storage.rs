use crate::models::{Branch, File, Message, Session, SessionData};
use anyhow::{Context, Result};
use std::fs;
use std::path::PathBuf;

#[derive(Clone)]
pub struct Storage {
    base_path: PathBuf,
}

impl Storage {
    pub fn new(app_handle: &tauri::AppHandle) -> Result<Self> {
        use tauri::Manager;

        let base_path = app_handle
            .path()
            .app_data_dir()
            .map_err(|e| anyhow::anyhow!("Failed to get app data directory: {}", e))?;

        // Create base directory if it doesn't exist
        fs::create_dir_all(&base_path).context("Failed to create app data directory")?;

        // Create sessions directory
        let sessions_dir = base_path.join("sessions");
        fs::create_dir_all(&sessions_dir).context("Failed to create sessions directory")?;

        Ok(Self { base_path })
    }

    fn session_file_path(&self, session_id: &str) -> PathBuf {
        self.base_path
            .join("sessions")
            .join(format!("{}.json", session_id))
    }

    pub fn save_session(&self, data: &SessionData) -> Result<()> {
        let path = self.session_file_path(&data.session.id);
        let json = serde_json::to_string_pretty(data)
            .context("Failed to serialize session data")?;
        fs::write(&path, json)
            .context(format!("Failed to write session file: {:?}", path))?;
        Ok(())
    }

    pub fn load_session(&self, session_id: &str) -> Result<SessionData> {
        let path = self.session_file_path(session_id);
        let json = fs::read_to_string(&path)
            .context(format!("Failed to read session file: {:?}", path))?;
        let data = serde_json::from_str(&json)
            .context("Failed to deserialize session data")?;
        Ok(data)
    }

    pub fn session_exists(&self, session_id: &str) -> bool {
        self.session_file_path(session_id).exists()
    }

    pub fn list_sessions(&self) -> Result<Vec<Session>> {
        let sessions_dir = self.base_path.join("sessions");
        let mut sessions = Vec::new();

        if let Ok(entries) = fs::read_dir(&sessions_dir) {
            for entry in entries.flatten() {
                if let Ok(file_type) = entry.file_type() {
                    if file_type.is_file() {
                        if let Ok(data) = self.load_session(
                            &entry.file_name().to_string_lossy().replace(".json", "")
                        ) {
                            if !data.session.is_archived {
                                sessions.push(data.session);
                            }
                        }
                    }
                }
            }
        }

        // Sort by updated_at descending
        sessions.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(sessions)
    }

    pub fn list_archived_sessions(&self) -> Result<Vec<Session>> {
        let sessions_dir = self.base_path.join("sessions");
        let mut sessions = Vec::new();

        if let Ok(entries) = fs::read_dir(&sessions_dir) {
            for entry in entries.flatten() {
                if let Ok(file_type) = entry.file_type() {
                    if file_type.is_file() {
                        if let Ok(data) = self.load_session(
                            &entry.file_name().to_string_lossy().replace(".json", "")
                        ) {
                            if data.session.is_archived {
                                sessions.push(data.session);
                            }
                        }
                    }
                }
            }
        }

        // Sort by updated_at descending
        sessions.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(sessions)
    }

    pub fn delete_session(&self, session_id: &str) -> Result<()> {
        let path = self.session_file_path(session_id);
        if path.exists() {
            fs::remove_file(&path)
                .context(format!("Failed to delete session file: {:?}", path))?;
        }
        Ok(())
    }

    pub fn get_app_data_path(&self) -> String {
        self.base_path.to_string_lossy().to_string()
    }

    // File operations
    pub fn add_file(&self, session_id: &str, file: File) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        data.files.push(file);
        self.save_session(&data)?;
        Ok(())
    }

    pub fn remove_file(&self, session_id: &str, file_id: &str) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        data.files.retain(|f| f.id != file_id);
        self.save_session(&data)?;
        Ok(())
    }

    pub fn get_files(&self, session_id: &str) -> Result<Vec<File>> {
        let data = self.load_session(session_id)?;
        let mut files = data.files;
        files.sort_by_key(|f| f.order);
        Ok(files)
    }

    pub fn get_file(&self, session_id: &str, file_id: &str) -> Result<File> {
        let data = self.load_session(session_id)?;
        data.files
            .into_iter()
            .find(|f| f.id == file_id)
            .context("File not found")
    }

    pub fn update_file_content(&self, session_id: &str, file_id: &str, content: String) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        if let Some(file) = data.files.iter_mut().find(|f| f.id == file_id) {
            file.content = content;
            self.save_session(&data)?;
            Ok(())
        } else {
            Err(anyhow::anyhow!("File not found"))
        }
    }

    pub fn set_primary_file(&self, session_id: &str, file_id: &str) -> Result<()> {
        let mut data = self.load_session(session_id)?;

        // Unset all primary flags
        for file in &mut data.files {
            file.is_primary = false;
        }

        // Set the new primary file
        if let Some(file) = data.files.iter_mut().find(|f| f.id == file_id) {
            file.is_primary = true;
            data.session.primary_file_id = Some(file_id.to_string());
            self.save_session(&data)?;
            Ok(())
        } else {
            Err(anyhow::anyhow!("File not found"))
        }
    }

    pub fn reorder_files(&self, session_id: &str, file_ids: Vec<String>) -> Result<()> {
        let mut data = self.load_session(session_id)?;

        // Update order based on the provided list
        for (index, file_id) in file_ids.iter().enumerate() {
            if let Some(file) = data.files.iter_mut().find(|f| &f.id == file_id) {
                file.order = index;
            }
        }

        self.save_session(&data)?;
        Ok(())
    }

    // Message operations
    pub fn add_message(&self, session_id: &str, message: Message) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        data.messages.push(message);
        self.save_session(&data)?;
        Ok(())
    }

    pub fn get_branch_messages(&self, session_id: &str, branch_id: &str) -> Result<Vec<Message>> {
        let data = self.load_session(session_id)?;

        // First, get messages that belong to this branch
        let mut branch_messages: Vec<Message> = data
            .messages
            .iter()
            .filter(|m| m.branch_id == branch_id)
            .cloned()
            .collect();

        // If the branch has no messages, it might be a new branch
        // Get messages from parent branch up to the branch point
        if branch_messages.is_empty() {
            if let Some(branch) = data.branches.iter().find(|b| b.id == branch_id) {
                if let Some(parent_message_id) = &branch.parent_message_id {
                    // Find the parent message and its branch
                    if let Some(parent_msg) = data.messages.iter().find(|m| &m.id == parent_message_id) {
                        let parent_branch_id = &parent_msg.branch_id;

                        // Collect all messages from parent branch up to and including parent message
                        let mut messages_to_include = Vec::new();
                        let mut current_msg_id = Some(parent_message_id.clone());

                        // Walk backwards from parent message to root
                        while let Some(msg_id) = current_msg_id {
                            if let Some(msg) = data.messages.iter().find(|m| m.id == msg_id) {
                                messages_to_include.push(msg.clone());
                                current_msg_id = msg.parent_message_id.clone();
                            } else {
                                break;
                            }
                        }

                        // Reverse to get chronological order
                        messages_to_include.reverse();
                        branch_messages = messages_to_include;
                    }
                }
            }
        }

        // Sort by timestamp
        branch_messages.sort_by_key(|m| m.timestamp);
        Ok(branch_messages)
    }

    pub fn update_message(&self, session_id: &str, message_id: &str, content: String) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        if let Some(message) = data.messages.iter_mut().find(|m| m.id == message_id) {
            message.content = content;
            self.save_session(&data)?;
            Ok(())
        } else {
            Err(anyhow::anyhow!("Message not found"))
        }
    }

    // Branch operations
    pub fn add_branch(&self, session_id: &str, branch: Branch) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        data.branches.push(branch);
        self.save_session(&data)?;
        Ok(())
    }

    pub fn get_branch(&self, session_id: &str, branch_id: &str) -> Result<Branch> {
        let data = self.load_session(session_id)?;
        data.branches
            .into_iter()
            .find(|b| b.id == branch_id)
            .context("Branch not found")
    }

    pub fn update_branch_file_states(&self, session_id: &str, branch_id: &str, file_states: std::collections::HashMap<String, String>) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        if let Some(branch) = data.branches.iter_mut().find(|b| b.id == branch_id) {
            branch.file_states = file_states;
            self.save_session(&data)?;
            Ok(())
        } else {
            Err(anyhow::anyhow!("Branch not found"))
        }
    }

    pub fn update_session_current_branch(&self, session_id: &str, branch_id: &str) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        data.session.current_branch_id = branch_id.to_string();
        self.save_session(&data)?;
        Ok(())
    }

    pub fn update_session_timestamp(&self, session_id: &str) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        data.session.updated_at = chrono::Utc::now().timestamp_millis();
        self.save_session(&data)?;
        Ok(())
    }

    pub fn archive_session(&self, session_id: &str) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        data.session.is_archived = true;
        self.save_session(&data)?;
        Ok(())
    }

    pub fn restore_session(&self, session_id: &str) -> Result<()> {
        let mut data = self.load_session(session_id)?;
        data.session.is_archived = false;
        self.save_session(&data)?;
        Ok(())
    }
}
