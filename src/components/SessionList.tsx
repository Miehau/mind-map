import { useApp } from "../context/AppContext";
import { Button } from "./ui/button";
import { ScrollArea } from "./ui/scroll-area";
import { Plus, Trash2 } from "lucide-react";

export function SessionList() {
  const { sessions, currentSession, createNewSession, selectSession, deleteCurrentSession } =
    useApp();

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString();
  };

  const handleCreateSession = async () => {
    console.log('Button clicked - creating session');

    // Test basic Tauri connectivity first
    try {
      const appDataPath = await import('../api').then(m => m.getAppDataPath());
      console.log('Tauri is working! App data path:', appDataPath);
    } catch (err) {
      console.error('Tauri connection failed:', err);
      alert('Tauri backend not connected: ' + err);
      return;
    }

    createNewSession().catch(err => {
      console.error('Error in handleCreateSession:', err);
      alert(`Error creating session: ${err}`);
    });
  };

  console.log('SessionList render - sessions:', sessions.length);

  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b">
        <Button
          onClick={handleCreateSession}
          className="w-full"
          size="sm"
          type="button"
        >
          <Plus className="h-4 w-4 mr-2" />
          New Session
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {sessions.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              No sessions yet. Create one to get started.
            </div>
          ) : (
            sessions.map((session) => (
              <div
                key={session.id}
                className={`p-3 rounded-md cursor-pointer transition-colors ${
                  currentSession?.id === session.id
                    ? "bg-accent text-accent-foreground"
                    : "hover:bg-accent/50"
                }`}
                onClick={() => selectSession(session.id)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">
                      Session {session.id.slice(0, 8)}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {formatDate(session.updated_at)}
                    </div>
                  </div>
                  {currentSession?.id === session.id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 ml-2"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCurrentSession();
                      }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
