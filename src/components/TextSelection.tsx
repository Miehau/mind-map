import { useState, useEffect } from "react";
import { Button } from "./ui/button";
import { MessageSquarePlus } from "lucide-react";

interface TextSelectionProps {
  onAddToChat: (text: string) => void;
}

export function TextSelection({ onAddToChat }: TextSelectionProps) {
  const [selection, setSelection] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (sel && sel.toString().trim().length > 0) {
        const range = sel.getRangeAt(0);
        const rect = range.getBoundingClientRect();

        setSelection({
          text: sel.toString().trim(),
          x: rect.left + rect.width / 2,
          y: rect.top - 40, // Position above selection
        });
      } else {
        setSelection(null);
      }
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    document.addEventListener("mouseup", handleSelectionChange);

    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
      document.removeEventListener("mouseup", handleSelectionChange);
    };
  }, []);

  const handleAddToChat = () => {
    if (selection) {
      onAddToChat(selection.text);
      setSelection(null);
      window.getSelection()?.removeAllRanges();
    }
  };

  if (!selection) return null;

  return (
    <div
      className="fixed z-50 bg-popover text-popover-foreground rounded-md shadow-lg border"
      style={{
        left: `${selection.x}px`,
        top: `${selection.y}px`,
        transform: "translateX(-50%)",
      }}
    >
      <Button
        variant="ghost"
        size="sm"
        onClick={handleAddToChat}
        className="flex items-center gap-2"
      >
        <MessageSquarePlus className="h-4 w-4" />
        Add to chat
      </Button>
    </div>
  );
}
