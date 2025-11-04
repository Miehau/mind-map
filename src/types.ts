// Data Models matching CONTRACT.md

export interface Session {
  id: string;                    // UUID
  created_at: number;            // Unix timestamp
  updated_at: number;            // Unix timestamp
  primary_file_id: string | null; // ID of primary file
  current_branch_id: string;     // Currently active branch
  workspace_path: string | null; // Permanent workspace directory path
}

export interface File {
  id: string;                    // UUID
  session_id: string;            // Parent session
  path: string | null;           // Filesystem path (null if unsaved)
  content: string;               // File content
  is_primary: boolean;           // Whether this is the primary file
  order: number;                 // Display order in file list
}

export interface FileReference {
  file_id: string;               // Referenced file
  operation: "read" | "write";   // Type of operation
  line_start: number | null;     // For text selections
  line_end: number | null;       // For text selections
}

export interface TextReference {
  file_id: string;               // Referenced file ID
  file_name: string;             // File name for display
  line_start: number;            // Starting line number (1-indexed)
  line_end: number;              // Ending line number (1-indexed)
  preview: string;               // Short preview of selected text
}

export interface Message {
  id: string;                    // UUID
  branch_id: string;             // Parent branch
  role: "user" | "assistant";    // Message sender
  content: string;               // Message text
  timestamp: number;             // Unix timestamp
  parent_message_id: string | null; // Previous message in branch
  file_references: FileReference[]; // Files mentioned in message
  is_error: boolean;             // Whether this is an error message
}

export interface Branch {
  id: string;                    // UUID
  session_id: string;            // Parent session
  parent_message_id: string | null; // Message where branch started
  created_at: number;            // Unix timestamp
  file_states: Record<string, string>; // file_id -> content snapshot
  description?: string;          // AI-generated short description
}

export interface ConversationTree {
  session_id: string;
  branches: Branch[];
  messages: Message[];           // All messages across all branches
}

// Event payload types

export interface MessageChunkEvent {
  message_id: string;
  chunk: string;
  is_complete: boolean;
}

export interface MessageErrorEvent {
  message_id: string;
  error: string;
}

export interface CLIErrorEvent {
  error: string;
  is_fatal: boolean;
}

export interface FileToolCallEvent {
  path: string;
  kind: "created" | "modified" | "deleted";
}

// File filter for dialogs
export interface FileFilter {
  name: string;
  extensions: string[];
}
