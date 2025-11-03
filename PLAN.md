# Mind Map - Claude Code CLI Wrapper

## Project Vision
A desktop application that wraps the claude-code CLI, providing a graphical interface for collaborative document editing with AI assistance. Primary use case: writing documentation, plans, RFCs, and other text-based work.

## Core Layout

### Three-Panel Design
1. **Left Panel**: Chat Sessions (Tab 1) / Conversation Tree (Tab 2)
2. **Middle Panel**: Markdown Document Editor
3. **Right Panel**: AI Chat Interface

---

## Requirements

### 1. Left Panel

#### Tab 1: Chat Sessions
- [ ] Display list of chat sessions (identified by ID)
- [ ] Each session shows:
  - Session ID
  - Timestamp (created/last modified)
- [ ] Sessions auto-create when opening a file (unless session already exists for that file)
- [ ] Ability to select/switch between sessions
- [ ] Ability to delete sessions (move to trash/archive)
- [ ] Sessions persist between app restarts in app data directory
- [ ] Sessions save automatically after each message

#### Tab 2: Conversation Tree
- [ ] Visual tree diagram (like git graph) showing conversation branches
- [ ] Ability to branch from any AI message to explore different directions
- [ ] When branching, conversation splits into separate paths
- [ ] Clicking on a node/message in tree navigates to that point in conversation
- [ ] All branches share the same files/documents
- [ ] When navigating between branches, prompt user to keep/discard file state changes

### 2. Middle Panel - Document Editor

#### Basic Editor
- [ ] Plain text Markdown editor (no preview initially)
- [ ] Display current file path/name if opened from filesystem
- [ ] Support for multiple files per session (list of files associated with session)
- [ ] One "primary" file per session
- [ ] Ability to:
  - Add files to session
  - Remove files from session (without deleting them)
  - Reorder files in the list
  - See which file is currently primary
  - Switch between files in session
- [ ] Auto-save when switching files or sessions
- [ ] Files do NOT automatically become AI context

#### File Operations
- [ ] Open file from filesystem (file picker dialog)
- [ ] Save file to filesystem (manual save dialog)
- [ ] New session starts with no files
- [ ] "Start" button creates a new unsaved file (saved locally until user manually saves)

#### Text Selection
- [ ] User can select text in editor
- [ ] Pop-over appears with "Add to chat" option
- [ ] Short text (<10 words): insert into chat with formatting
- [ ] Long text (10+ words): create reference link in chat that highlights text in editor

#### Diff View (for AI suggestions)
- [ ] Show side-by-side diff in middle panel when AI suggests changes
- [ ] User can approve/reject changes
- [ ] Auto-mode toggle: applies changes immediately without showing diff
- [ ] Auto-mode toggle accessible in chat input area

#### Branch-Aware State
- [ ] Middle panel shows file state from current branch's perspective
- [ ] Files maintain separate states per branch

### 3. Right Panel - AI Chat Interface

#### Message Display
- [ ] Scrollable chat message list
- [ ] Display user messages
- [ ] Display AI responses with streaming (show partial text as it generates)
- [ ] Show which file each message is related to (when AI reads via tool call)
- [ ] Messages associated with current chat session
- [ ] Copy individual messages

#### Message Input
- [ ] Multi-line textarea
- [ ] Send button
- [ ] Ctrl+Enter keyboard shortcut to send
- [ ] Auto-mode toggle for applying AI suggestions

#### AI Response Controls
- [ ] Stop/cancel button during AI generation
- [ ] Loading indicator when AI is responding
- [ ] Retry option for AI responses

#### Context Management
- [ ] AI reads files via tool calls (detects when needed)
- [ ] User can manually add text selections to chat
- [ ] AI has access to tree of open files in session

### 4. Claude Code CLI Integration
- [ ] claude-code CLI is a hard requirement
- [ ] Use default claude-code CLI configuration
- [ ] Spawn CLI as child process
- [ ] Send messages to CLI and receive responses
- [ ] Handle streaming responses from CLI
- [ ] AI reads files via tool calls (not automatically)
- [ ] Show CLI errors in chat as error message AND as toast/notification

### 5. Data Persistence
- [ ] Store sessions in app data directory
- [ ] Store messages associated with sessions
- [ ] Store conversation tree/branches per session
- [ ] Store file list and primary file per session
- [ ] Store file state per branch
- [ ] Deleted sessions move to trash/archive
- [ ] Auto-save after each message

### 6. UI/UX Features
- [ ] Resizable panels with drag handles
- [ ] Dark theme
- [ ] Settings/preferences dialog (menu-based, not priority)

---

## Technical Considerations

### Architecture
- Tauri backend spawns claude-code CLI process
- Stream responses from CLI to frontend
- Storage in app data directory (SQLite or JSON)
- Handle multiple files per session
- Track conversation tree/branches
- Maintain file state per branch

### Performance
- Efficient rendering for large documents
- Efficient chat message list
- Background processing for CLI communication

---

## Future Enhancements (Not in V1)
- [ ] Markdown preview (split view or toggle)
- [ ] Undo/redo in editor
- [ ] Session naming (using small model to generate names)
- [ ] Export conversation
- [ ] Keyboard shortcuts (beyond Ctrl+Enter)
- [ ] Search/filter through sessions
- [ ] Auto-generated context for open files
- [ ] Line numbers
- [ ] Recent files list
- [ ] Drag and drop files
