import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  Session,
  File,
  Message,
  FileReference,
  Branch,
  ConversationTree,
  FileFilter,
  MessageChunkEvent,
  MessageErrorEvent,
  CLIErrorEvent,
  FileToolCallEvent,
} from "./types";

// Session Commands

export async function createSession(): Promise<Session> {
  return await invoke("create_session");
}

export async function getSession(sessionId: string): Promise<Session> {
  return await invoke("get_session", { sessionId });
}

export async function listSessions(): Promise<Session[]> {
  return await invoke("list_sessions");
}

export async function listArchivedSessions(): Promise<Session[]> {
  return await invoke("list_archived_sessions");
}

export async function deleteSession(sessionId: string): Promise<void> {
  return await invoke("delete_session", { sessionId });
}

export async function restoreSession(sessionId: string): Promise<void> {
  return await invoke("restore_session", { sessionId });
}

export async function updateSessionTimestamp(sessionId: string): Promise<void> {
  return await invoke("update_session_timestamp", { sessionId });
}

// File Commands

export async function addFileToSession(
  sessionId: string,
  path: string | null
): Promise<File> {
  return await invoke("add_file_to_session", { sessionId, path });
}

export async function removeFileFromSession(
  sessionId: string,
  fileId: string
): Promise<void> {
  return await invoke("remove_file_from_session", { sessionId, fileId });
}

export async function getSessionFiles(sessionId: string): Promise<File[]> {
  return await invoke("get_session_files", { sessionId });
}

export async function updateFileContent(
  fileId: string,
  content: string
): Promise<void> {
  return await invoke("update_file_content", { fileId, content });
}

export async function saveFileToDisk(
  fileId: string,
  path: string
): Promise<void> {
  return await invoke("save_file_to_disk", { fileId, path });
}

export async function loadFileFromDisk(path: string): Promise<string> {
  return await invoke("load_file_from_disk", { path });
}

export async function syncFileFromDisk(
  sessionId: string,
  fileId: string,
  filePath: string
): Promise<void> {
  return await invoke("sync_file_from_disk", { sessionId, fileId, filePath });
}

export async function setPrimaryFile(
  sessionId: string,
  fileId: string
): Promise<void> {
  return await invoke("set_primary_file", { sessionId, fileId });
}

export async function reorderFiles(
  sessionId: string,
  fileIds: string[]
): Promise<void> {
  return await invoke("reorder_files", { sessionId, fileIds });
}

// Message Commands

export async function sendMessage(
  sessionId: string,
  branchId: string,
  content: string,
  fileReferences: FileReference[]
): Promise<Message> {
  return await invoke("send_message", {
    sessionId,
    branchId,
    content,
    fileReferences,
  });
}

export async function getBranchMessages(branchId: string): Promise<Message[]> {
  return await invoke("get_branch_messages", { branchId });
}

export async function updateMessageContent(
  sessionId: string,
  messageId: string,
  content: string
): Promise<void> {
  return await invoke("update_message_content", { sessionId, messageId, content });
}

export async function retryLastMessage(branchId: string): Promise<void> {
  return await invoke("retry_last_message", { branchId });
}

export async function stopGeneration(): Promise<void> {
  return await invoke("stop_generation");
}

// Branch Commands

export async function createBranch(
  sessionId: string,
  parentMessageId: string
): Promise<Branch> {
  return await invoke("create_branch", { sessionId, parentMessageId });
}

export async function getConversationTree(
  sessionId: string
): Promise<ConversationTree> {
  return await invoke("get_conversation_tree", { sessionId });
}

export async function switchBranch(
  sessionId: string,
  branchId: string,
  keepFileChanges: boolean
): Promise<void> {
  return await invoke("switch_branch", { sessionId, branchId, keepFileChanges });
}

export async function getBranchFileStates(
  branchId: string
): Promise<Record<string, string>> {
  return await invoke("get_branch_file_states", { branchId });
}

export async function updateBranchFileStates(
  branchId: string,
  fileStates: Record<string, string>
): Promise<void> {
  return await invoke("update_branch_file_states", { branchId, fileStates });
}

// Utility Commands

export async function getAppDataPath(): Promise<string> {
  return await invoke("get_app_data_path");
}

export async function openFileDialog(
  title: string,
  filters?: FileFilter[]
): Promise<string | null> {
  return await invoke("open_file_dialog", { title, filters: filters || [] });
}

export async function saveFileDialog(
  title: string,
  defaultName: string,
  filters?: FileFilter[]
): Promise<string | null> {
  return await invoke("save_file_dialog", { title, defaultName, filters: filters || [] });
}

export async function startFileWatcher(workspacePath: string): Promise<void> {
  return await invoke("start_file_watcher", { workspacePath });
}

// Event Listeners

export async function onMessageChunk(
  handler: (event: MessageChunkEvent) => void
): Promise<UnlistenFn> {
  return await listen<MessageChunkEvent>("message_chunk", (event) => {
    handler(event.payload);
  });
}

export async function onMessageError(
  handler: (event: MessageErrorEvent) => void
): Promise<UnlistenFn> {
  return await listen<MessageErrorEvent>("message_error", (event) => {
    handler(event.payload);
  });
}

export async function onCLIError(
  handler: (event: CLIErrorEvent) => void
): Promise<UnlistenFn> {
  return await listen<CLIErrorEvent>("cli_error", (event) => {
    handler(event.payload);
  });
}

export async function onFileToolCall(
  handler: (event: FileToolCallEvent) => void
): Promise<UnlistenFn> {
  return await listen<FileToolCallEvent>("file_tool_call", (event) => {
    handler(event.payload);
  });
}
