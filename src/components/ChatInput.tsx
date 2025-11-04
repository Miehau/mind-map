import { useState } from "react";
import { useApp } from "../context/AppContext";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import { Send, Square } from "lucide-react";

export function ChatInput() {
  const { currentSession, isGenerating, sendMessage, stopGeneration } = useApp();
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
