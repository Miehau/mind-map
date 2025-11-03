import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "./ui/resizable";
import { SessionList } from "./SessionList";
import { ConversationTree } from "./ConversationTree";
import { FileList } from "./FileList";
import { Editor } from "./Editor";
import { ChatMessages } from "./ChatMessages";
import { ChatInput } from "./ChatInput";
import { Toast } from "./ui/toast";
import { useApp } from "../context/AppContext";

export function Layout() {
  const { error, clearError } = useApp();

  return (
    <div className="h-screen w-screen overflow-hidden dark flex flex-col">
      {/* Title bar with drag region */}
      <div
        data-tauri-drag-region
        className="h-8 bg-background border-b flex items-center px-4 text-xs text-muted-foreground select-none"
      >
        Mind Map - Claude Code Wrapper
      </div>

      <div className="flex-1 overflow-hidden">
        <ResizablePanelGroup direction="horizontal">
        {/* Left Panel */}
        <ResizablePanel defaultSize={20}>
          <div className="h-full flex flex-col bg-background border-r">
            <Tabs defaultValue="sessions" className="flex-1 flex flex-col">
              <TabsList className="w-full border-b px-4 py-2">
                <TabsTrigger value="sessions" className="flex-1">
                  Sessions
                </TabsTrigger>
                <TabsTrigger value="tree" className="flex-1">
                  Tree
                </TabsTrigger>
              </TabsList>
              <TabsContent value="sessions" className="flex-1 overflow-hidden p-0 mt-0">
                <SessionList />
              </TabsContent>
              <TabsContent value="tree" className="flex-1 overflow-hidden p-0 mt-0">
                <ConversationTree />
              </TabsContent>
            </Tabs>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* Middle Panel */}
        <ResizablePanel defaultSize={40}>
          <div className="h-full flex flex-col bg-background">
            <FileList />
            <div className="flex-1 overflow-hidden">
              <Editor />
            </div>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* Right Panel */}
        <ResizablePanel defaultSize={40}>
          <div className="h-full flex flex-col bg-background border-l">
            <div className="flex-1 overflow-hidden">
              <ChatMessages />
            </div>
            <div className="border-t">
              <ChatInput />
            </div>
          </div>
        </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      {error && <Toast message={error} onClose={clearError} />}
    </div>
  );
}
