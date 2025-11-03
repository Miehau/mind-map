import { useApp } from "../context/AppContext";
import { ScrollArea } from "./ui/scroll-area";
import { MessageItem } from "./MessageItem";
import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";

export function ChatMessages() {
  const { messages, currentSession, isGenerating } = useApp();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  if (!currentSession) {
    return (
      <div className="h-full flex items-center justify-center p-4">
        <div className="text-center text-muted-foreground">
          <p className="text-lg mb-2">No session selected</p>
          <p className="text-sm">Create or select a session to start chatting</p>
        </div>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full" ref={scrollRef}>
      <div className="flex flex-col">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center p-8">
            <div className="text-center text-muted-foreground">
              <p className="text-sm">No messages yet. Start a conversation below.</p>
            </div>
          </div>
        ) : (
          messages.map((message) => <MessageItem key={message.id} message={message} />)
        )}

        {isGenerating && (
          <div className="flex items-center justify-center p-4 gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">AI is thinking...</span>
          </div>
        )}
      </div>
    </ScrollArea>
  );
}
