import { useMemo, useCallback } from "react";
import {
  ReactFlow,
  Node,
  Edge,
  Background,
  Controls,
  NodeTypes,
  Handle,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import { Branch, Message } from "../types";
import { User, MessageSquare, GitBranch as BranchIcon } from "lucide-react";

interface TreeGraphFlowProps {
  branches: Branch[];
  messages: Message[];
  currentBranchId: string;
  onMessageClick?: (message: Message) => void;
  onSwitchBranch?: (branchId: string, keepChanges: boolean) => void;
  onCreateBranch?: (parentMessageId: string) => void;
}

// Custom node components
function MessageNode({ data }: { data: any }) {
  const isUser = data.message.role === "user";
  const isCurrentBranch = data.isCurrentBranch;

  return (
    <div
      className={`px-4 py-3 rounded-lg border-2 min-w-[200px] max-w-[300px] cursor-pointer transition-all hover:shadow-md ${
        isCurrentBranch
          ? isUser
            ? "bg-primary/10 border-primary"
            : "bg-accent border-accent-foreground/20"
          : isUser
          ? "bg-primary/5 border-primary/40"
          : "bg-muted border-border"
      }`}
      onClick={() => data.onClick(data.message)}
    >
      <Handle type="target" position={Position.Top} className="!bg-primary" />

      <div className="flex items-center gap-2 mb-2">
        {isUser ? (
          <User className="h-4 w-4 text-primary" />
        ) : (
          <MessageSquare className="h-4 w-4 text-muted-foreground" />
        )}
        <span className="text-xs font-semibold">
          {isUser ? "You" : "Assistant"}
        </span>
        <span className="text-xs text-muted-foreground ml-auto">
          {new Date(data.message.timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>

      <p className="text-xs line-clamp-3">
        {data.message.content || (data.message.role === "assistant" ? "Thinking..." : "")}
      </p>

      {data.message.role === "assistant" && !data.message.is_error && data.onCreateBranch && (
        <button
          className="mt-2 text-xs text-primary hover:text-primary/80 flex items-center gap-1"
          onClick={(e) => {
            e.stopPropagation();
            if (
              window.confirm(
                "Create a new branch from this message? This will allow you to explore a different conversation direction."
              )
            ) {
              data.onCreateBranch(data.message.id);
            }
          }}
        >
          <BranchIcon className="h-3 w-3" />
          Branch
        </button>
      )}

      <Handle type="source" position={Position.Bottom} className="!bg-primary" />
    </div>
  );
}

function BranchLabelNode({ data }: { data: any }) {
  return (
    <div
      className={`px-3 py-2 rounded-md border text-center font-medium ${
        data.isCurrentBranch
          ? "bg-primary text-primary-foreground border-primary"
          : "bg-background text-foreground border-border"
      }`}
    >
      <div className="flex items-center gap-2 justify-center">
        <BranchIcon className="h-4 w-4" />
        <span className="text-sm">{data.label}</span>
      </div>
      {!data.isCurrentBranch && (
        <button
          className="mt-1 text-xs underline hover:no-underline"
          onClick={() => {
            const keepChanges = window.confirm("Keep file changes from current branch?");
            data.onSwitchBranch(data.branchId, keepChanges);
          }}
        >
          Switch
        </button>
      )}
      <Handle type="source" position={Position.Bottom} className="!bg-primary" />
    </div>
  );
}

const nodeTypes: NodeTypes = {
  message: MessageNode,
  branchLabel: BranchLabelNode,
};

// Dagre layout configuration
const getLayoutedElements = (nodes: Node[], edges: Edge[]) => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: "TB", ranksep: 80, nodesep: 40 });

  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: node.width || 300, height: node.height || 100 });
  });

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - (node.width || 300) / 2,
        y: nodeWithPosition.y - (node.height || 100) / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
};

export function TreeGraphFlow({
  branches,
  messages,
  currentBranchId,
  onMessageClick,
  onSwitchBranch,
  onCreateBranch,
}: TreeGraphFlowProps) {
  // Build nodes and edges from branches and messages
  const { nodes, edges } = useMemo(() => {
    const nodesList: Node[] = [];
    const edgesList: Edge[] = [];

    // Group messages by branch
    const messagesByBranch = new Map<string, Message[]>();
    messages.forEach((msg) => {
      if (!messagesByBranch.has(msg.branch_id)) {
        messagesByBranch.set(msg.branch_id, []);
      }
      messagesByBranch.get(msg.branch_id)!.push(msg);
    });

    // Sort messages chronologically within each branch
    messagesByBranch.forEach((msgs) => {
      msgs.sort((a, b) => a.timestamp - b.timestamp);
    });

    // Build nodes for each branch
    branches.forEach((branch) => {
      const branchMessages = messagesByBranch.get(branch.id) || [];
      const isCurrentBranch = branch.id === currentBranchId;

      // Add branch label node if it's not the main branch or has a parent
      if (branch.parent_message_id) {
        nodesList.push({
          id: `branch-${branch.id}`,
          type: "branchLabel",
          position: { x: 0, y: 0 }, // Will be set by dagre
          data: {
            label: branch.description || `Branch ${branch.id.slice(0, 6)}`,
            isCurrentBranch,
            branchId: branch.id,
            onSwitchBranch,
          },
        });

        // Connect branch label to parent message
        if (branch.parent_message_id) {
          edgesList.push({
            id: `edge-${branch.parent_message_id}-branch-${branch.id}`,
            source: branch.parent_message_id,
            target: `branch-${branch.id}`,
            type: "smoothstep",
            animated: isCurrentBranch,
            style: {
              stroke: isCurrentBranch ? "hsl(var(--primary))" : "hsl(var(--border))",
              strokeWidth: 2,
            },
          });
        }
      }

      // Add message nodes
      branchMessages.forEach((message, index) => {
        nodesList.push({
          id: message.id,
          type: "message",
          position: { x: 0, y: 0 }, // Will be set by dagre
          data: {
            message,
            isCurrentBranch,
            onClick: onMessageClick,
            onCreateBranch,
          },
        });

        // Connect messages in sequence
        if (index > 0) {
          const prevMessage = branchMessages[index - 1];
          edgesList.push({
            id: `edge-${prevMessage.id}-${message.id}`,
            source: prevMessage.id,
            target: message.id,
            type: "smoothstep",
            animated: isCurrentBranch,
            style: {
              stroke: isCurrentBranch ? "hsl(var(--primary))" : "hsl(var(--border))",
              strokeWidth: 2,
            },
          });
        } else if (branch.parent_message_id && index === 0) {
          // First message in branch connects to branch label
          edgesList.push({
            id: `edge-branch-${branch.id}-${message.id}`,
            source: `branch-${branch.id}`,
            target: message.id,
            type: "smoothstep",
            animated: isCurrentBranch,
            style: {
              stroke: isCurrentBranch ? "hsl(var(--primary))" : "hsl(var(--border))",
              strokeWidth: 2,
            },
          });
        }
      });
    });

    return getLayoutedElements(nodesList, edgesList);
  }, [branches, messages, currentBranchId, onMessageClick, onSwitchBranch, onCreateBranch]);

  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (node.type === "message" && onMessageClick) {
        onMessageClick(node.data.message);
      }
    },
    [onMessageClick]
  );

  if (branches.length === 0 || messages.length === 0) {
    return (
      <div className="flex items-center justify-center h-full p-8 text-sm text-muted-foreground">
        No messages yet. Start a conversation to see the tree.
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={onNodeClick}
        fitView
        attributionPosition="bottom-left"
        proOptions={{ hideAttribution: true }}
        className="bg-background"
      >
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}
