import { useMemo } from "react";
import { Branch, Message } from "../types";
import { Button } from "./ui/button";
import { MessageSquare, User, GitBranch } from "lucide-react";

interface TreeGraphProps {
  branches: Branch[];
  messages: Message[];
  currentBranchId: string;
  onMessageClick?: (message: Message) => void;
  onSwitchBranch?: (branchId: string, keepChanges: boolean) => void;
  onCreateBranch?: (parentMessageId: string) => void;
}

export function TreeGraph({
  branches,
  messages,
  currentBranchId,
  onMessageClick,
  onSwitchBranch,
  onCreateBranch,
}: TreeGraphProps) {
  // Group messages by branch and sort chronologically
  const branchesWithMessages = useMemo(() => {
    return branches.map((branch) => {
      const branchMessages = messages
        .filter((m) => m.branch_id === branch.id)
        .sort((a, b) => a.timestamp - b.timestamp);

      return {
        branch,
        messages: branchMessages,
      };
    });
  }, [branches, messages]);

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (branchesWithMessages.length === 0 || messages.length === 0) {
    return (
      <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">
        No messages yet. Start a conversation to see the tree.
      </div>
    );
  }

  return (
    <div className="p-4 space-y-6">
      {branchesWithMessages.map(({ branch, messages: branchMessages }) => {
        const isCurrentBranch = branch.id === currentBranchId;
        const parentMessage = branch.parent_message_id
          ? messages.find((m) => m.id === branch.parent_message_id)
          : null;

        return (
          <div key={branch.id} className="space-y-2">
            {/* Branch header */}
            <div
              className={`flex items-center gap-2 px-3 py-2 rounded-md border ${
                isCurrentBranch
                  ? "border-primary bg-accent"
                  : "border-border bg-background"
              }`}
            >
              <GitBranch className="h-4 w-4" />
              <div className="flex-1">
                <div className="text-sm font-medium">
                  {branch.description || `Branch ${branch.id.slice(0, 6)}`}
                  {isCurrentBranch && (
                    <span className="ml-2 text-xs text-primary">(current)</span>
                  )}
                </div>
                {parentMessage && (
                  <div className="text-xs text-muted-foreground">
                    Branched from message at {formatTime(parentMessage.timestamp)}
                  </div>
                )}
                <div className="text-xs text-muted-foreground">
                  {branchMessages.length} message{branchMessages.length !== 1 ? "s" : ""}
                </div>
              </div>

              {!isCurrentBranch && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => {
                    const keepChanges = window.confirm(
                      "Keep file changes from current branch?"
                    );
                    onSwitchBranch?.(branch.id, keepChanges);
                  }}
                >
                  Switch
                </Button>
              )}
            </div>

            {/* Branch messages */}
            <div className="ml-4 space-y-1 border-l-2 border-border pl-4">
              {branchMessages.map((message) => (
                <div
                  key={message.id}
                  className="group flex items-start gap-2 py-2 px-2 hover:bg-accent/30 rounded cursor-pointer"
                  onClick={() => onMessageClick?.(message)}
                >
                  {/* Message icon */}
                  <div className="flex-shrink-0 mt-0.5">
                    {message.role === "user" ? (
                      <User className="h-4 w-4 text-primary" />
                    ) : (
                      <MessageSquare className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>

                  {/* Message content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold">
                        {message.role === "user" ? "You" : "Assistant"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatTime(message.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-foreground line-clamp-2">
                      {message.content ||
                        (message.role === "assistant" ? "Thinking..." : "")}
                    </p>
                  </div>

                  {/* Branch button for assistant messages */}
                  {message.role === "assistant" && !message.is_error && onCreateBranch && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          window.confirm(
                            "Create a new branch from this message? This will allow you to explore a different conversation direction."
                          )
                        ) {
                          onCreateBranch(message.id);
                        }
                      }}
                      title="Branch from this message"
                    >
                      <GitBranch className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
