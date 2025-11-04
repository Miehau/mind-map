import { useState } from "react";
import { useApp } from "../context/AppContext";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import { Send, Square, X, FileText } from "lucide-react";

export function ChatInput() {
  const { currentSession, isGenerating, sendMessage, stopGeneration, pendingReferences, removeTextReference } = useApp();
  const [input, setInput] = useState("");

  const handleSend = async () => {
    if (!input.trim() || !currentSession || isGenerating) return;

    const message = input;
    setInput("");
    await sendMessage(message, []);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    } else if (e.key === "Enter" && e.metaKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleStop = () => {
    stopGeneration();
  };

  return (
    <div className="p-4">
      <div className="flex flex-col gap-2">
        {/* Display pending references */}
        {pendingReferences.length > 0 && (
          <div className="flex flex-wrap gap-2 p-2 bg-muted rounded-md">
            {pendingReferences.map((ref, index) => (
              <div
                key={index}
                className="flex items-center gap-2 bg-background border rounded-md px-2 py-1 text-xs"
              >
                <FileText className="h-3 w-3 text-muted-foreground" />
                <span className="font-medium">{ref.file_name}</span>
                <span className="text-muted-foreground">
                  {ref.line_start === ref.line_end
                    ? `line ${ref.line_start}`
                    : `lines ${ref.line_start}-${ref.line_end}`}
                </span>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground max-w-[200px] truncate">
                  {ref.preview}
                </span>
                <button
                  onClick={() => removeTextReference(index)}
                  className="ml-1 hover:bg-muted rounded-sm p-0.5"
                  aria-label="Remove reference"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            currentSession
              ? "Type your message... (Enter to send, Shift+Enter for new line)"
              : "Please create or select a session first"
          }
          className="min-h-[100px] resize-none text-foreground"
          disabled={!currentSession || isGenerating}
        />
        <div className="flex justify-between items-center">
          <div className="text-xs text-muted-foreground">
            {pendingReferences.length > 0 && (
              <span className="mr-2">
                {pendingReferences.length} reference{pendingReferences.length > 1 ? 's' : ''} attached ·
              </span>
            )}
            Enter or ⌘Enter to send
          </div>
          <div className="flex gap-2">
            {isGenerating ? (
              <Button variant="destructive" size="sm" onClick={handleStop}>
                <Square className="h-4 w-4 mr-2" />
                Stop
              </Button>
            ) : (
              <Button
                onClick={handleSend}
                size="sm"
                disabled={!input.trim() || !currentSession}
              >
                <Send className="h-4 w-4 mr-2" />
                Send
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
