import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { Session, File, Message, Branch, ConversationTree, TextReference, FileReference } from "../types";
import * as api from "../api";
import { toast } from "sonner";

interface AppContextType {
  // State
  sessions: Session[];
  currentSession: Session | null;
  currentBranch: Branch | null;
  files: File[];
  currentFile: File | null;
  messages: Message[];
  conversationTree: ConversationTree | null;
  isGenerating: boolean;
  pendingReferences: TextReference[];

  // Session actions
  loadSessions: () => Promise<void>;
  createNewSession: () => Promise<void>;
  selectSession: (sessionId: string) => Promise<void>;
  deleteCurrentSession: () => Promise<void>;

  // File actions
  addFile: (path: string | null) => Promise<void>;
  removeFile: (fileId: string) => Promise<void>;
  selectFile: (fileId: string) => void;
  updateCurrentFileContent: (content: string) => void;
  saveCurrentFile: (path?: string) => Promise<void>;
  setPrimaryFile: (fileId: string) => Promise<void>;
  reorderFiles: (fileIds: string[]) => Promise<void>;

  // Message actions
  sendMessage: (content: string, fileReferences: any[]) => Promise<void>;
  retryMessage: () => Promise<void>;
  stopGeneration: () => Promise<void>;

  // Reference actions
  addTextReference: (reference: TextReference) => void;
  removeTextReference: (index: number) => void;
  clearTextReferences: () => void;

  // Branch actions
  loadConversationTree: () => Promise<void>;
  createBranch: (parentMessageId: string) => Promise<void>;
  switchBranch: (branchId: string, keepChanges: boolean) => Promise<void>;

  // Error handling
  error: string | null;
  clearError: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSession, setCurrentSession] = useState<Session | null>(null);
  const [currentBranch, setCurrentBranch] = useState<Branch | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationTree, setConversationTree] = useState<ConversationTree | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingReferences, setPendingReferences] = useState<TextReference[]>([]);

  // Load sessions on mount
  useEffect(() => {
    loadSessions();
  }, []);

  // File tool call event handler - must be defined before useEffect
  const handleFileToolCall = useCallback(async (event: { path: string; kind: string }) => {
    console.log('[Frontend] Received file_tool_call event:', event);

    if (!currentSession) {
      console.log('[Frontend] No current session, ignoring file change');
      return;
    }

    // Handle file changes based on kind
    if (event.kind === 'modified' || event.kind === 'created') {
      console.log(`[Frontend] File ${event.kind}: ${event.path}`);

      // Find the file in the current session's files - use exact relative path matching
      const matchingFile = files.find(f => {
        if (!f.path || !currentSession.workspace_path) return false;

        // Extract relative path from full path
        const relativePath = f.path.replace(currentSession.workspace_path + '/', '');
        return relativePath === event.path;
      });

      if (matchingFile) {
        console.log(`[Frontend] Syncing file ${matchingFile.id} from disk`);
        try {
          // Get the full path to the file (workspace_path + relative path)
          const fullPath = `${currentSession.workspace_path}/${event.path}`;
          await api.syncFileFromDisk(currentSession.id, matchingFile.id, fullPath);

          // Reload files to get updated content
          const updatedFiles = await api.getSessionFiles(currentSession.id);
          setFiles(updatedFiles);

          // If this is the currently open file, update currentFile state
          setCurrentFile(prevFile => {
            if (prevFile && prevFile.id === matchingFile.id) {
              const updatedFile = updatedFiles.find(f => f.id === matchingFile.id);
              if (updatedFile) {
                // Extract filename from path for toast notification
                const fileName = event.path.split('/').pop() || event.path;
                toast.success(`${fileName} was updated`);
                return updatedFile;
              }
            }
            return prevFile;
          });

          console.log('[Frontend] ✓ File synced successfully');
        } catch (err) {
          console.error('[Frontend] Failed to sync file:', err);
          toast.error(`Failed to reload ${event.path}`);
        }
      } else {
        console.log(`[Frontend] File ${event.path} not found in session files`);
        console.log('[Frontend] Current files:', files.map(f => ({ id: f.id, path: f.path })));
      }
    } else if (event.kind === 'deleted') {
      console.log(`[Frontend] File deleted: ${event.path}`);

      // Find the deleted file using exact relative path
      const deletedFile = files.find(f => {
        if (!f.path || !currentSession.workspace_path) return false;
        const relativePath = f.path.replace(currentSession.workspace_path + '/', '');
        return relativePath === event.path;
      });

      if (deletedFile) {
        // Remove file from session
        setFiles(prevFiles => prevFiles.filter(f => f.id !== deletedFile.id));

        // If it was the current file, clear or switch to another file
        setCurrentFile(prevFile => {
          if (prevFile && prevFile.id === deletedFile.id) {
            const fileName = event.path.split('/').pop() || event.path;
            toast.warning(`${fileName} was deleted`);
            // Switch to the first available file
            const remainingFiles = files.filter(f => f.id !== deletedFile.id);
            return remainingFiles[0] || null;
          }
          return prevFile;
        });

        console.log('[Frontend] ✓ File removed from session');
      }
    }
  }, [files, currentSession]);

  // Set up event listeners
  useEffect(() => {
    console.log('[Frontend] Setting up event listeners...');
    let unlistenFunctions: (() => void)[] = [];
    let isCleanedUp = false;

    async function setupListeners() {
      const unlistenChunk = await api.onMessageChunk((event) => {
        console.log('[Frontend] Received message_chunk event:', event);

        // Only update content if there's actually new content
        if (event.chunk.length > 0) {
          setMessages((prev) => {
            const msgIndex = prev.findIndex((m) => m.id === event.message_id);
            console.log('[Frontend] Message index:', msgIndex, 'Total messages:', prev.length);

            if (msgIndex >= 0) {
              console.log('[Frontend] Appending to existing message');
              const updated = [...prev];
              updated[msgIndex] = {
                ...updated[msgIndex],
                content: updated[msgIndex].content + event.chunk,
              };
              return updated;
            } else {
              console.log('[Frontend] Creating new assistant message');
              // Create new message if it doesn't exist
              return [
                ...prev,
                {
                  id: event.message_id,
                  branch_id: currentSession?.current_branch_id || "",
                  role: "assistant" as const,
                  content: event.chunk,
                  timestamp: Date.now(),
                  parent_message_id: prev.length > 0 ? prev[prev.length - 1].id : null,
                  file_references: [],
                  is_error: false,
                },
              ];
            }
          });
        }

        if (event.is_complete) {
          console.log('[Frontend] Message complete, stopping generation');
          setIsGenerating(false);

          // Save the message content to storage
          if (currentSession) {
            setMessages((prev) => {
              const message = prev.find((m) => m.id === event.message_id);
              if (message) {
                console.log('[Frontend] Saving message content to storage');
                api.updateMessageContent(currentSession.id, event.message_id, message.content)
                  .catch((err) => console.error('[Frontend] Failed to save message content:', err));
              }
              return prev;
            });
          }
        }
      });
      if (isCleanedUp) {
        unlistenChunk();
        return;
      }
      unlistenFunctions.push(unlistenChunk);
      console.log('[Frontend] ✓ message_chunk listener set up');

      const unlistenError = await api.onMessageError((event) => {
        console.log('[Frontend] Received message_error event:', event);
        setError(event.error);
        setIsGenerating(false);
        setMessages((prev) => {
          const msgIndex = prev.findIndex((m) => m.id === event.message_id);
          if (msgIndex >= 0) {
            const updated = [...prev];
            updated[msgIndex] = {
              ...updated[msgIndex],
              is_error: true,
            };
            return updated;
          }
          return prev;
        });
      });
      if (isCleanedUp) {
        unlistenError();
        return;
      }
      unlistenFunctions.push(unlistenError);
      console.log('[Frontend] ✓ message_error listener set up');

      const unlistenCLIError = await api.onCLIError((event) => {
        console.log('[Frontend] Received cli_error event:', event);
        setError(`CLI Error: ${event.error}`);
        if (event.is_fatal) {
          setIsGenerating(false);
        }
      });
      if (isCleanedUp) {
        unlistenCLIError();
        return;
      }
      unlistenFunctions.push(unlistenCLIError);
      console.log('[Frontend] ✓ cli_error listener set up');

      const unlistenToolCall = await api.onFileToolCall(handleFileToolCall);
      if (isCleanedUp) {
        unlistenToolCall();
        return;
      }
      unlistenFunctions.push(unlistenToolCall);
      console.log('[Frontend] ✓ file_tool_call listener set up');
    }

    setupListeners().then(() => {
      console.log('[Frontend] ✓ All event listeners ready');
    });

    return () => {
      isCleanedUp = true;
      unlistenFunctions.forEach(fn => fn());
      console.log('[Frontend] Cleaned up event listeners');
    };
  }, [currentSession, handleFileToolCall]);

  const loadSessions = useCallback(async () => {
    try {
      const sessionList = await api.listSessions();
      setSessions(sessionList);
    } catch (err) {
      setError(`Failed to load sessions: ${err}`);
    }
  }, []);

  const selectSession = useCallback(async (sessionId: string) => {
    try {
      console.log('Selecting session:', sessionId);
      const session = await api.getSession(sessionId);
      console.log('Session loaded:', session);
      setCurrentSession(session);

      const sessionFiles = await api.getSessionFiles(sessionId);
      console.log('Files loaded:', sessionFiles);
      setFiles(sessionFiles);
      setCurrentFile(sessionFiles.find((f) => f.is_primary) || sessionFiles[0] || null);

      const branchMessages = await api.getBranchMessages(session.current_branch_id);
      console.log('Messages loaded:', branchMessages);
      setMessages(branchMessages);

      const tree = await api.getConversationTree(sessionId);
      console.log('Tree loaded:', tree);
      setConversationTree(tree);
      setCurrentBranch(tree.branches.find((b) => b.id === session.current_branch_id) || null);

      // Initialize file watcher for the workspace
      if (session.workspace_path) {
        console.log('[FileWatcher] Initializing file watcher for workspace:', session.workspace_path);
        try {
          await api.startFileWatcher(session.workspace_path);
          console.log('[FileWatcher] ✓ File watcher initialized');
        } catch (err) {
          console.error('[FileWatcher] Failed to initialize file watcher:', err);
          // Non-fatal, just log the error
        }
      }
    } catch (err) {
      console.error('Failed to load session:', err);
      setError(`Failed to load session: ${err}`);
    }
  }, []);

  const createNewSession = useCallback(async () => {
    try {
      console.log('Creating new session...');
      const session = await api.createSession();
      console.log('Session created:', session);
      setSessions((prev) => [...prev, session]);

      // Use selectSession to load session details and initialize file watcher
      await selectSession(session.id);
    } catch (err) {
      console.error('Failed to create session:', err);
      setError(`Failed to create session: ${err}`);
    }
  }, [selectSession]);

  const deleteCurrentSession = useCallback(async () => {
    if (!currentSession) return;
    try {
      await api.deleteSession(currentSession.id);
      setSessions((prev) => prev.filter((s) => s.id !== currentSession.id));
      setCurrentSession(null);
      setFiles([]);
      setCurrentFile(null);
      setMessages([]);
      setConversationTree(null);
      setCurrentBranch(null);
    } catch (err) {
      setError(`Failed to delete session: ${err}`);
    }
  }, [currentSession]);

  const addFile = useCallback(
    async (path: string | null) => {
      if (!currentSession) return;
      try {
        const file = await api.addFileToSession(currentSession.id, path);
        setFiles((prev) => [...prev, file]);
        if (!currentFile) {
          setCurrentFile(file);
        }
      } catch (err) {
        setError(`Failed to add file: ${err}`);
      }
    },
    [currentSession, currentFile]
  );

  const removeFile = useCallback(
    async (fileId: string) => {
      if (!currentSession) return;
      try {
        await api.removeFileFromSession(currentSession.id, fileId);
        setFiles((prev) => prev.filter((f) => f.id !== fileId));
        if (currentFile?.id === fileId) {
          setCurrentFile(files.find((f) => f.id !== fileId) || null);
        }
      } catch (err) {
        setError(`Failed to remove file: ${err}`);
      }
    },
    [currentSession, currentFile, files]
  );

  const selectFile = useCallback(
    (fileId: string) => {
      const file = files.find((f) => f.id === fileId);
      if (file) {
        setCurrentFile(file);
      }
    },
    [files]
  );

  const updateCurrentFileContent = useCallback(
    (content: string) => {
      if (!currentFile) return;
      setCurrentFile({ ...currentFile, content });
      setFiles((prev) =>
        prev.map((f) => (f.id === currentFile.id ? { ...f, content } : f))
      );
    },
    [currentFile]
  );

  const saveCurrentFile = useCallback(
    async (path?: string) => {
      if (!currentFile) return;
      try {
        await api.updateFileContent(currentFile.id, currentFile.content);
        const savePath = path || currentFile.path;
        if (savePath) {
          await api.saveFileToDisk(currentFile.id, savePath);
        }
      } catch (err) {
        setError(`Failed to save file: ${err}`);
      }
    },
    [currentFile]
  );

  const setPrimaryFile = useCallback(
    async (fileId: string) => {
      if (!currentSession) return;
      try {
        await api.setPrimaryFile(currentSession.id, fileId);
        setFiles((prev) =>
          prev.map((f) => ({ ...f, is_primary: f.id === fileId }))
        );
      } catch (err) {
        setError(`Failed to set primary file: ${err}`);
      }
    },
    [currentSession]
  );

  const reorderFiles = useCallback(
    async (fileIds: string[]) => {
      if (!currentSession) return;
      try {
        await api.reorderFiles(currentSession.id, fileIds);
        const reordered = fileIds
          .map((id) => files.find((f) => f.id === id))
          .filter(Boolean) as File[];
        setFiles(reordered);
      } catch (err) {
        setError(`Failed to reorder files: ${err}`);
      }
    },
    [currentSession, files]
  );

  const sendMessage = useCallback(
    async (content: string, fileReferences: any[]) => {
      if (!currentSession || !currentBranch) return;
      try {
        console.log('[Frontend] Sending message...', { content, sessionId: currentSession.id, branchId: currentBranch.id });

        // Convert pending TextReferences to FileReferences
        const referencesFromPending: FileReference[] = pendingReferences.map(ref => ({
          file_id: ref.file_id,
          operation: "read" as const,
          line_start: ref.line_start,
          line_end: ref.line_end,
        }));

        // Combine with any additional file references
        const allReferences = [...referencesFromPending, ...fileReferences];

        setIsGenerating(true);
        const userMessage = await api.sendMessage(
          currentSession.id,
          currentBranch.id,
          content,
          allReferences
        );
        console.log('[Frontend] User message sent:', userMessage);
        setMessages((prev) => [...prev, userMessage]);

        // Clear pending references after successful send
        setPendingReferences([]);

        console.log('[Frontend] Waiting for AI response...');
      } catch (err) {
        console.error('[Frontend] Failed to send message:', err);
        setError(`Failed to send message: ${err}`);
        setIsGenerating(false);
      }
    },
    [currentSession, currentBranch, pendingReferences]
  );

  const retryMessage = useCallback(async () => {
    if (!currentBranch) return;
    try {
      setIsGenerating(true);
      await api.retryLastMessage(currentBranch.id);
    } catch (err) {
      setError(`Failed to retry message: ${err}`);
      setIsGenerating(false);
    }
  }, [currentBranch]);

  const stopGeneration = useCallback(async () => {
    try {
      await api.stopGeneration();
      setIsGenerating(false);
    } catch (err) {
      setError(`Failed to stop generation: ${err}`);
    }
  }, []);

  const loadConversationTree = useCallback(async () => {
    if (!currentSession) return;
    try {
      const tree = await api.getConversationTree(currentSession.id);
      setConversationTree(tree);
    } catch (err) {
      setError(`Failed to load conversation tree: ${err}`);
    }
  }, [currentSession]);

  const createBranch = useCallback(
    async (parentMessageId: string) => {
      if (!currentSession) return;
      try {
        const branch = await api.createBranch(currentSession.id, parentMessageId);
        setCurrentBranch(branch);

        // Load messages for the new branch (up to the parent message)
        const branchMessages = await api.getBranchMessages(branch.id);
        setMessages(branchMessages);

        await loadConversationTree();
      } catch (err) {
        setError(`Failed to create branch: ${err}`);
      }
    },
    [currentSession, loadConversationTree]
  );

  const switchBranch = useCallback(
    async (branchId: string, keepChanges: boolean) => {
      if (!currentSession) return;
      try {
        await api.switchBranch(currentSession.id, branchId, keepChanges);
        const branchMessages = await api.getBranchMessages(branchId);
        setMessages(branchMessages);
        setCurrentBranch(
          conversationTree?.branches.find((b) => b.id === branchId) || null
        );
      } catch (err) {
        setError(`Failed to switch branch: ${err}`);
      }
    },
    [currentSession, conversationTree]
  );

  const addTextReference = useCallback((reference: TextReference) => {
    setPendingReferences((prev) => [...prev, reference]);
  }, []);

  const removeTextReference = useCallback((index: number) => {
    setPendingReferences((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearTextReferences = useCallback(() => {
    setPendingReferences([]);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value: AppContextType = {
    sessions,
    currentSession,
    currentBranch,
    files,
    currentFile,
    messages,
    conversationTree,
    isGenerating,
    pendingReferences,
    loadSessions,
    createNewSession,
    selectSession,
    deleteCurrentSession,
    addFile,
    removeFile,
    selectFile,
    updateCurrentFileContent,
    saveCurrentFile,
    setPrimaryFile,
    reorderFiles,
    sendMessage,
    retryMessage,
    stopGeneration,
    addTextReference,
    removeTextReference,
    clearTextReferences,
    loadConversationTree,
    createBranch,
    switchBranch,
    error,
    clearError,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}
