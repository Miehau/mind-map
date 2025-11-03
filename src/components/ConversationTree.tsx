import { useApp } from "../context/AppContext";
import { ScrollArea } from "./ui/scroll-area";
import { TreeGraph } from "./TreeGraph";
import type { Message } from "../types";

export function ConversationTree() {
  const { conversationTree, currentBranch, switchBranch, createBranch } = useApp();

  if (!conversationTree) {
    return (
      <div className="h-full flex items-center justify-center p-4">
        <div className="text-center text-sm text-muted-foreground">
          No conversation tree available.
          <br />
          Start chatting to see the conversation structure.
        </div>
      </div>
    );
  }

  const handleMessageClick = async (message: Message) => {
    // Check if we need to switch branches first
    if (message.branch_id !== currentBranch?.id) {
      console.log(`Switching to branch ${message.branch_id} to view message`);
      const keepChanges = window.confirm(
        "This message is in a different branch. Keep file changes from current branch?"
      );
      await switchBranch(message.branch_id, keepChanges);

      // Wait a bit for the branch to switch and messages to render
      setTimeout(() => scrollToMessage(message.id), 300);
    } else {
      scrollToMessage(message.id);
    }
  };

  const scrollToMessage = (messageId: string) => {
    const messageElement = document.querySelector(`[data-message-id="${messageId}"]`);
    if (messageElement) {
      messageElement.scrollIntoView({ behavior: "smooth", block: "center" });
      // Briefly highlight the message
      messageElement.classList.add("ring-2", "ring-primary");
      setTimeout(() => {
        messageElement.classList.remove("ring-2", "ring-primary");
      }, 2000);
    }
  };

  return (
    <ScrollArea className="h-full">
      <div className="py-2">
        <div className="px-4 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b">
          Conversation Tree
        </div>
        <TreeGraph
          branches={conversationTree.branches}
          messages={conversationTree.messages}
          currentBranchId={currentBranch?.id || ""}
          onMessageClick={handleMessageClick}
          onSwitchBranch={switchBranch}
          onCreateBranch={createBranch}
        />
      </div>
    </ScrollArea>
  );
}
