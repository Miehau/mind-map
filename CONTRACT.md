# Frontend-Backend Contract

This document defines the interface between the React frontend and Rust Tauri backend, enabling parallel development.

---

## Data Models

### Session
```typescript
interface Session {
  id: string;                    // UUID
  created_at: number;            // Unix timestamp
  updated_at: number;            // Unix timestamp
  primary_file_id: string | null; // ID of primary file
  current_branch_id: string;     // Currently active branch
}
```

### File
```typescript
interface File {
  id: string;                    // UUID
  session_id: string;            // Parent session
  path: string | null;           // Filesystem path (null if unsaved)
  content: string;               // File content
  is_primary: boolean;           // Whether this is the primary file
  order: number;                 // Display order in file list
}
```

### Message
```typescript
interface Message {
  id: string;                    // UUID
  branch_id: string;             // Parent branch
  role: "user" | "assistant";    // Message sender
  content: string;               // Message text
  timestamp: number;             // Unix timestamp
  parent_message_id: string | null; // Previous message in branch
  file_references: FileReference[]; // Files mentioned in message
  is_error: boolean;             // Whether this is an error message
}
```

### FileReference
```typescript
interface FileReference {
  file_id: string;               // Referenced file
  operation: "read" | "write";   // Type of operation
  line_start: number | null;     // For text selections
  line_end: number | null;       // For text selections
}
```

### Branch
```typescript
interface Branch {
  id: string;                    // UUID
  session_id: string;            // Parent session
  parent_message_id: string | null; // Message where branch started
  created_at: number;            // Unix timestamp
  file_states: Record<string, string>; // file_id -> content snapshot
}
```

### ConversationTree
```typescript
interface ConversationTree {
  session_id: string;
  branches: Branch[];
  messages: Message[];           // All messages across all branches
}
```

---

## Backend Responsibilities

### 1. Session Management
- Create, read, update, delete sessions
- Track session metadata (timestamps, primary file)
- Persist sessions to app data directory
- Manage session archiving (trash)
- Track current branch per session

### 2. File Management
- Add/remove files from sessions
- Read/write files to filesystem
- Track file order and primary status
- Store unsaved file content locally
- Maintain file states per branch

### 3. Message & Branch Management
- Store messages with parent relationships
- Create and manage branches
- Track message history per branch
- Store file references in messages
- Navigate between branches

### 4. Claude CLI Integration
- Spawn claude-code CLI process
- Send messages to CLI
- Receive and stream responses
- Handle CLI errors
- Manage CLI lifecycle (start/stop/restart)

### 5. Data Persistence
- SQLite or JSON storage in app data directory
- Save sessions, messages, branches, files
- Handle migrations if needed
- Manage trash/archive

---

## Frontend Responsibilities

### 1. UI Rendering
- Three-panel layout with resizable dividers
- Session list (Tab 1) and conversation tree (Tab 2)
- Markdown editor with file list
- Chat interface with message list and input

### 2. User Interactions
- Handle user input in chat and editor
- Text selection and "Add to chat" pop-over
- File open/save dialogs (using Tauri dialogs)
- Branch navigation and creation
- Apply/reject diff view

### 3. State Management
- Current session, branch, file
- Editor content and dirty state
- Chat messages and streaming state
- UI state (panels, tabs, modals)

### 4. Event Handling
- Listen for streaming message events
- Listen for error events
- Update UI reactively based on backend events

---

## Tauri Commands (Backend → Frontend Interface)

### Session Commands

#### `create_session() -> Session`
Creates a new session with no files.

#### `get_session(session_id: string) -> Session`
Retrieves session by ID.

#### `list_sessions() -> Session[]`
Lists all active sessions (not archived).

#### `list_archived_sessions() -> Session[]`
Lists all archived sessions.

#### `delete_session(session_id: string) -> void`
Moves session to archive.

#### `restore_session(session_id: string) -> void`
Restores session from archive.

#### `update_session_timestamp(session_id: string) -> void`
Updates the `updated_at` timestamp.

### File Commands

#### `add_file_to_session(session_id: string, path: string | null) -> File`
Adds a file to session. If path is null, creates unsaved file.

#### `remove_file_from_session(session_id: string, file_id: string) -> void`
Removes file from session (doesn't delete from filesystem).

#### `get_session_files(session_id: string) -> File[]`
Gets all files for a session, ordered.

#### `update_file_content(file_id: string, content: string) -> void`
Updates file content in memory.

#### `save_file_to_disk(file_id: string, path: string) -> void`
Saves file content to filesystem path.

#### `load_file_from_disk(path: string) -> string`
Reads file content from filesystem.

#### `set_primary_file(session_id: string, file_id: string) -> void`
Sets the primary file for a session.

#### `reorder_files(session_id: string, file_ids: string[]) -> void`
Reorders files in the session.

### Message Commands

#### `send_message(session_id: string, branch_id: string, content: string, file_references: FileReference[]) -> Message`
Sends user message and triggers AI response. Returns user message immediately.
AI response will stream via events.

#### `get_branch_messages(branch_id: string) -> Message[]`
Gets all messages in a branch, ordered by parent relationships.

#### `retry_last_message(branch_id: string) -> void`
Retries the last AI message. Streams new response via events.

#### `stop_generation() -> void`
Stops current AI generation.

### Branch Commands

#### `create_branch(session_id: string, parent_message_id: string) -> Branch`
Creates a new branch starting from a message.

#### `get_conversation_tree(session_id: string) -> ConversationTree`
Gets the full conversation tree for a session.

#### `switch_branch(session_id: string, branch_id: string, keep_file_changes: boolean) -> void`
Switches to a different branch. If keep_file_changes is true, applies current file states to the branch.

#### `get_branch_file_states(branch_id: string) -> Record<string, string>`
Gets file content snapshots for a branch.

#### `update_branch_file_states(branch_id: string, file_states: Record<string, string>) -> void`
Updates file states for a branch.

### Utility Commands

#### `get_app_data_path() -> string`
Returns the app data directory path.

#### `open_file_dialog(title: string, filters: FileFilter[]) -> string | null`
Opens native file picker. Returns selected path or null.

#### `save_file_dialog(title: string, default_name: string, filters: FileFilter[]) -> string | null`
Opens native save dialog. Returns selected path or null.

---

## Events (Backend → Frontend)

### `message_chunk`
Emitted during AI response streaming.
```typescript
{
  message_id: string,    // Message being streamed
  chunk: string,         // Partial content
  is_complete: boolean   // Whether streaming is done
}
```

### `message_error`
Emitted when AI response fails.
```typescript
{
  message_id: string,
  error: string          // Error description
}
```

### `cli_error`
Emitted when claude-code CLI encounters an error.
```typescript
{
  error: string,         // Error description
  is_fatal: boolean      // Whether CLI needs restart
}
```

### `file_tool_call`
Emitted when AI reads a file via tool call.
```typescript
{
  message_id: string,
  file_id: string,
  operation: "read" | "write"
}
```

---

## Error Handling

### Backend Errors
Backend commands should return `Result<T, E>` in Rust. Frontend receives errors as exceptions when calling `invoke()`.

### Error Types
- `SessionNotFound` - Session ID doesn't exist
- `FileNotFound` - File ID doesn't exist
- `BranchNotFound` - Branch ID doesn't exist
- `IOError` - Filesystem error
- `CLIError` - Claude CLI error
- `StorageError` - Database/persistence error

### Frontend Error Display
- Show errors in chat as error messages (is_error: true)
- Show toast notification for errors
- Handle gracefully and allow retry

---

## File Operations Flow

### Opening a File
1. Frontend calls `open_file_dialog()`
2. Frontend calls `load_file_from_disk(path)`
3. Frontend checks if session exists for this file (by path comparison)
4. If no session exists, frontend calls `create_session()` and `add_file_to_session(session_id, path)`
5. If session exists, frontend switches to that session

### Saving a File
1. If file has path: backend calls `save_file_to_disk(file_id, existing_path)`
2. If file is unsaved:
   - Frontend calls `save_file_dialog()`
   - Frontend calls `save_file_to_disk(file_id, new_path)`
   - Backend updates file path

### Auto-save on Switch
1. Frontend calls `update_file_content(file_id, content)` before switching
2. If file has path, backend saves to disk automatically
3. If file is unsaved, backend stores in local state

---

## Message Flow

### Sending a Message
1. Frontend calls `send_message(session_id, branch_id, content, file_references)`
2. Backend returns user message immediately
3. Backend spawns claude-code CLI interaction
4. Backend emits `message_chunk` events as AI responds
5. Backend emits `file_tool_call` events when AI reads files
6. Backend emits final `message_chunk` with `is_complete: true`
7. Backend calls `update_session_timestamp(session_id)`

### Handling Streaming
1. Frontend creates placeholder AI message
2. Frontend listens for `message_chunk` events
3. Frontend appends chunks to message content
4. On `is_complete: true`, frontend finalizes message

---

## Branch Flow

### Creating a Branch
1. User clicks "branch" on an AI message
2. Frontend calls `create_branch(session_id, parent_message_id)`
3. Backend creates branch with current file states snapshot
4. Backend sets session's current_branch_id to new branch
5. Frontend switches to conversation tree tab and highlights new branch

### Switching Branches
1. User clicks on branch in tree
2. Frontend checks if current files have unsaved changes
3. Frontend prompts user: "Keep changes from current branch?"
4. Frontend calls `switch_branch(session_id, branch_id, keep_changes)`
5. Backend restores file states from target branch
6. Frontend reloads file content and messages

---

## Data Storage Structure (Backend Implementation Detail)

This is a suggestion for backend implementation, not part of the contract:

### SQLite Schema
```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  created_at INTEGER,
  updated_at INTEGER,
  primary_file_id TEXT,
  current_branch_id TEXT,
  is_archived BOOLEAN DEFAULT 0
);

CREATE TABLE files (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  path TEXT,
  content TEXT,
  is_primary BOOLEAN,
  order_index INTEGER,
  FOREIGN KEY (session_id) REFERENCES sessions(id)
);

CREATE TABLE branches (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  parent_message_id TEXT,
  created_at INTEGER,
  FOREIGN KEY (session_id) REFERENCES sessions(id)
);

CREATE TABLE branch_file_states (
  branch_id TEXT,
  file_id TEXT,
  content TEXT,
  PRIMARY KEY (branch_id, file_id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (file_id) REFERENCES files(id)
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  branch_id TEXT,
  role TEXT,
  content TEXT,
  timestamp INTEGER,
  parent_message_id TEXT,
  is_error BOOLEAN DEFAULT 0,
  FOREIGN KEY (branch_id) REFERENCES branches(id)
);

CREATE TABLE message_file_references (
  message_id TEXT,
  file_id TEXT,
  operation TEXT,
  line_start INTEGER,
  line_end INTEGER,
  FOREIGN KEY (message_id) REFERENCES messages(id),
  FOREIGN KEY (file_id) REFERENCES files(id)
);
```

---

## Agent Division

### Backend Agent Tasks
1. Implement all Tauri commands listed above
2. Set up SQLite database with schema
3. Implement data persistence layer
4. Implement claude-code CLI spawning and communication
5. Implement streaming via Tauri events
6. Handle error cases and return appropriate errors
7. Implement file I/O operations
8. Implement session/branch/message CRUD operations

### Frontend Agent Tasks
1. Build three-panel layout with resizable dividers
2. Implement session list and conversation tree tabs
3. Build Markdown editor with file list
4. Build chat interface with streaming support
5. Implement text selection and "Add to chat" feature
6. Build diff view for AI suggestions
7. Handle all Tauri command invocations
8. Implement event listeners for streaming
9. Manage frontend state (React context/state)
10. Implement branch navigation UI
11. Build file open/save dialogs integration
12. Implement error display (chat + toast)

---

## Development Workflow

1. **Backend Agent** implements commands as stubs first (returning mock data)
2. **Frontend Agent** can develop against stubs
3. **Backend Agent** implements actual logic incrementally
4. Both agents test integration at command boundaries
5. Use TypeScript types from this contract in frontend
6. Use Rust structs matching these types in backend
