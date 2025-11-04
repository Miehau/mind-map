import { useState, useEffect, useRef } from "react";
import { useApp } from "../context/AppContext";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import { Save, Check, Loader2 } from "lucide-react";
import { saveFileDialog } from "../api";
import { TextSelection } from "./TextSelection";

export function Editor() {
  const { currentFile, updateCurrentFileContent, saveCurrentFile, sendMessage, currentSession } = useApp();
  const [selectedTextForChat, setSelectedTextForChat] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const saveTimeoutRef = useRef<number | null>(null);

  // Auto-save with 1 second debounce
  useEffect(() => {
    // Skip auto-save for untitled files (no path)
    if (!currentFile || !currentFile.path) {
      return;
    }

    // Clear previous timeout
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    // Set status to idle when content changes
    setSaveStatus('idle');

    // Set new timeout for auto-save
    saveTimeoutRef.current = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        await saveCurrentFile();
        setSaveStatus('saved');
        // Reset to idle after 2 seconds
        setTimeout(() => setSaveStatus('idle'), 2000);
      } catch (error) {
        console.error('Auto-save failed:', error);
        setSaveStatus('idle');
      }
    }, 1000);

    // Cleanup timeout on unmount or when dependencies change
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [currentFile?.content, currentFile?.path, saveCurrentFile]);

  const handleSave = async () => {
    if (!currentFile) return;

    // Cancel auto-save timeout if manual save is triggered
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    setSaveStatus('saving');
    try {
      if (currentFile.path) {
        await saveCurrentFile();
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
      } else {
        const path = await saveFileDialog("Save File", "untitled.md");
        if (path) {
          await saveCurrentFile(path);
          setSaveStatus('saved');
          setTimeout(() => setSaveStatus('idle'), 2000);
        } else {
          setSaveStatus('idle');
        }
      }
    } catch (error) {
      console.error('Save failed:', error);
      alert('Failed to save file');
      setSaveStatus('idle');
    }
  };

  const handleAddToChat = async (text: string) => {
    if (!currentSession) return;

    // For short text (<10 words), insert directly into chat
    const wordCount = text.split(/\s+/).length;

    if (wordCount < 10) {
      // Store selected text to be added to chat input
      setSelectedTextForChat(text);
    } else {
      // For long text, send as a message with context
      await sendMessage(`Here's a selection from the file:\n\n${text}`, []);
    }
  };

  if (!currentFile) {
    return (
      <div className="h-full flex items-center justify-center bg-background">
        <div className="text-center text-muted-foreground">
          <p className="text-lg mb-2">No file selected</p>
          <p className="text-sm">Add a file to start editing</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col relative">
      <div className="flex items-center justify-between p-2 border-b bg-background">
        <div className="text-sm font-medium">
          {currentFile.path
            ? currentFile.path.split("/").pop()
            : `Untitled ${currentFile.id.slice(0, 6)}`}
        </div>
        <div className="flex items-center gap-2">
          {currentFile.path && (
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              {saveStatus === 'saving' && (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Saving...</span>
                </>
              )}
              {saveStatus === 'saved' && (
                <>
                  <Check className="h-3 w-3 text-green-600" />
                  <span>Saved</span>
                </>
              )}
            </div>
          )}
          <Button variant="ghost" size="sm" onClick={handleSave}>
            <Save className="h-4 w-4 mr-2" />
            Save
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-hidden">
        <Textarea
          value={currentFile.content}
          onChange={(e) => updateCurrentFileContent(e.target.value)}
          className="h-full w-full resize-none border-0 rounded-none focus-visible:ring-0 focus-visible:ring-offset-0 font-mono text-sm text-foreground"
          placeholder="Start typing..."
        />
      </div>
      <TextSelection onAddToChat={handleAddToChat} />

      {selectedTextForChat && (
        <div className="absolute bottom-4 right-4 bg-accent border rounded-md p-3 shadow-lg max-w-xs">
          <div className="text-xs text-muted-foreground mb-2">Selected text copied. Paste in chat input.</div>
          <div className="text-sm mb-2 max-h-20 overflow-auto">{selectedTextForChat}</div>
          <Button size="sm" variant="ghost" onClick={() => setSelectedTextForChat(null)}>
            Dismiss
          </Button>
        </div>
      )}
    </div>
  );
}
