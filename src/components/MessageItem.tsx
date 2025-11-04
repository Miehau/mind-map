import { Message } from "../types";
import { Button } from "./ui/button";
import { Copy, GitBranch, FileText } from "lucide-react";
import { useApp } from "../context/AppContext";

interface MessageItemProps {
  message: Message;
}

export function MessageItem({ message }: MessageItemProps) {
  const { createBranch, files, conversationTree } = useApp();

  // Count child branches
  const childBranchCount = conversationTree?.branches.filter(
    (branch) => branch.parent_message_id === message.id
  ).length || 0;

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

  const handleViewBranches = () => {
    // Switch to the tree tab in the left panel
    // Find and click the "Tree" tab button
    const treeTab = document.querySelector('[data-state="inactive"][value="tree"]') as HTMLElement;
    if (treeTab) {
      treeTab.click();
    }

    // Scroll to this message in the tree (it will be highlighted as a branch point)
    setTimeout(() => {
      const treeElement = document.querySelector('[data-message-id="' + message.id + '"]');
      if (treeElement) {
        treeElement.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 100);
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
          {childBranchCount > 0 && (
            <button
              onClick={handleViewBranches}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 hover:bg-primary/20 text-primary text-xs font-medium transition-colors"
              title={`View ${childBranchCount} branch${childBranchCount > 1 ? 'es' : ''}`}
            >
              <GitBranch className="h-3 w-3" />
              <span>{childBranchCount}</span>
            </button>
          )}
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
        <div className="mt-3 flex flex-wrap gap-2">
          {message.file_references.map((ref, idx) => {
            const file = files.find(f => f.id === ref.file_id);
            const fileName = file?.path
              ? file.path.split("/").pop()
              : `Untitled ${ref.file_id.slice(0, 6)}`;

            return (
              <div
                key={idx}
                className="flex items-center gap-1.5 bg-muted/50 border rounded-md px-2 py-1 text-xs"
              >
                <FileText className="h-3 w-3 text-muted-foreground" />
                <span className="font-medium">{fileName}</span>
                {ref.line_start !== null && ref.line_end !== null && (
                  <>
                    <span className="text-muted-foreground">:</span>
                    <span className="text-muted-foreground">
                      {ref.line_start === ref.line_end
                        ? ref.line_start
                        : `${ref.line_start}-${ref.line_end}`}
                    </span>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
