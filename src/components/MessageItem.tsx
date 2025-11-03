import { Message } from "../types";
import { Button } from "./ui/button";
import { Copy, GitBranch } from "lucide-react";
import { useApp } from "../context/AppContext";

interface MessageItemProps {
  message: Message;
}

export function MessageItem({ message }: MessageItemProps) {
  const { createBranch } = useApp();

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString();
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
  };

  const handleBranch = () => {
    if (
      window.confirm(
        "Create a new branch from this message? This will allow you to explore a different conversation direction."
      )
    ) {
      createBranch(message.id);
    }
  };

  return (
    <div
      data-message-id={message.id}
      className={`p-4 transition-all ${
        message.role === "user"
          ? "bg-accent/50"
          : message.is_error
          ? "bg-destructive/10"
          : "bg-background"
      }`}
    >
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-semibold uppercase ${
              message.role === "user" ? "text-primary" : "text-muted-foreground"
            }`}
          >
            {message.role === "user" ? "You" : "Assistant"}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatTime(message.timestamp)}
          </span>
        </div>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={handleCopy}>
            <Copy className="h-3 w-3" />
          </Button>
          {message.role === "assistant" && !message.is_error && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={handleBranch}
              title="Branch from this message"
            >
              <GitBranch className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>

      <div
        className={`text-sm whitespace-pre-wrap ${
          message.is_error ? "text-destructive" : "text-foreground"
        }`}
      >
        {message.content || (message.role === "assistant" ? "Thinking..." : "")}
      </div>

      {message.file_references.length > 0 && (
        <div className="mt-2 text-xs text-muted-foreground">
          <div className="font-semibold mb-1">File References:</div>
          {message.file_references.map((ref, idx) => (
            <div key={idx}>
              {ref.operation === "read" ? "Read" : "Wrote"} file {ref.file_id.slice(0, 8)}
              {ref.line_start !== null && ` (lines ${ref.line_start}-${ref.line_end})`}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
