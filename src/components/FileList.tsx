import { useApp } from "../context/AppContext";
import { Button } from "./ui/button";
import { Plus, X, Star, FileText } from "lucide-react";
import { openFileDialog } from "../api";

export function FileList() {
  const {
    files,
    currentFile,
    currentSession,
    addFile,
    removeFile,
    selectFile,
    setPrimaryFile,
  } = useApp();

  const handleAddFile = async () => {
    if (!currentSession) {
      alert("Please create or select a session first");
      return;
    }

    const choice = window.confirm(
      "Do you want to open an existing file? Click OK to open, Cancel to create a new unsaved file."
    );

    if (choice) {
      const path = await openFileDialog("Open File");
      if (path) {
        await addFile(path);
      }
    } else {
      await addFile(null);
    }
  };

  const getFileName = (file: { path: string | null; id: string }) => {
    if (file.path) {
      return file.path.split("/").pop() || file.path;
    }
    return `Untitled ${file.id.slice(0, 6)}`;
  };

  return (
    <div className="border-b bg-background">
      <div className="flex items-center gap-2 p-2 overflow-x-auto">
        {files.map((file) => (
          <div
            key={file.id}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md cursor-pointer whitespace-nowrap ${
              currentFile?.id === file.id
                ? "bg-accent text-accent-foreground"
                : "hover:bg-accent/50"
            }`}
            onClick={() => selectFile(file.id)}
          >
            {file.is_primary && (
              <Star className="h-3 w-3 fill-current text-yellow-500" />
            )}
            <FileText className="h-3 w-3" />
            <span className="text-sm">{getFileName(file)}</span>
            <button
              className="ml-1 hover:bg-background/50 rounded p-0.5"
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm("Remove this file from the session?")) {
                  removeFile(file.id);
                }
              }}
            >
              <X className="h-3 w-3" />
            </button>
            {!file.is_primary && (
              <button
                className="ml-1 hover:bg-background/50 rounded p-0.5"
                onClick={(e) => {
                  e.stopPropagation();
                  setPrimaryFile(file.id);
                }}
                title="Set as primary file"
              >
                <Star className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={handleAddFile} className="gap-1">
          <Plus className="h-4 w-4" />
          <span className="text-xs">Add File</span>
        </Button>
      </div>
    </div>
  );
}
