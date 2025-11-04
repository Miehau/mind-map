use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Session {
    pub id: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub primary_file_id: Option<String>,
    pub current_branch_id: String,
    #[serde(default)]
    pub is_archived: bool,
    pub workspace_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct File {
    pub id: String,
    pub session_id: String,
    pub path: Option<String>,
    pub content: String,
    pub is_primary: bool,
    pub order: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Message {
    pub id: String,
    pub branch_id: String,
    pub role: String, // "user" or "assistant"
    pub content: String,
    pub timestamp: i64,
    pub parent_message_id: Option<String>,
    pub file_references: Vec<FileReference>,
    pub is_error: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileReference {
    pub file_id: String,
    pub operation: String, // "read" or "write"
    pub line_start: Option<usize>,
    pub line_end: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Branch {
    pub id: String,
    pub session_id: String,
    pub parent_message_id: Option<String>,
    pub created_at: i64,
    pub file_states: HashMap<String, String>, // file_id -> content
    #[serde(default)]
    pub description: Option<String>, // AI-generated short description
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationTree {
    pub session_id: String,
    pub branches: Vec<Branch>,
    pub messages: Vec<Message>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionData {
    pub session: Session,
    pub files: Vec<File>,
    pub branches: Vec<Branch>,
    pub messages: Vec<Message>,
}

impl SessionData {
    pub fn new(session_id: String) -> Self {
        let now = chrono::Utc::now().timestamp_millis();
        let initial_branch_id = uuid::Uuid::new_v4().to_string();

        let session = Session {
            id: session_id.clone(),
            created_at: now,
            updated_at: now,
            primary_file_id: None,
            current_branch_id: initial_branch_id.clone(),
            is_archived: false,
            workspace_path: None,
        };

        let initial_branch = Branch {
            id: initial_branch_id,
            session_id: session_id.clone(),
            parent_message_id: None,
            created_at: now,
            file_states: HashMap::new(),
            description: Some("Main conversation".to_string()),
        };

        Self {
            session,
            files: Vec::new(),
            branches: vec![initial_branch],
            messages: Vec::new(),
        }
    }
}
