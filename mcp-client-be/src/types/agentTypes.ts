import { AgentTask } from "../agent/complexAgent/state.js";

export type StreamChunk =
  | { type: "thinking"; content: string }
  | { type: "content"; content: string }
  | { type: "node_start"; node: string; runId?: string }
  | { type: "node_end"; node: string; runId?: string }
  | { type: "node_error"; node: string; runId?: string; message: string }
  | { type: "tool_start"; name: string; args: any; runId?: string }
  | { type: "tool_end"; name: string; output: string; runId?: string }
  | { type: "tool_error"; name: string; message: string; runId?: string }
  | { type: "error"; message: string }
  | { type: "summary_start" }
  | { type: "summary_end"; summary: string }
  | { type: "summary_error"; message: string }
  | { type: "plan_created"; tasks: AgentTask[] }
  | { type: "replanned"; tasks: AgentTask[] }
  | {
    type: "task_update";
    taskId: string;
    title: string;
    status: "in_progress";
    result: string;
    executionLimitReached: boolean;
  }
  | {
    type: "task_verified";
    taskId: string;
    title: string;
    status: "completed" | "failed";
    reason: string;
    missingCriteria: string[];
  }

export type typeRunAgentStream = {
  model: string;
  messages: Array<{ role: string; content: string }>;
  serverName: string;
  threadId: string;
  signal?: AbortSignal;
};

export type typeClassifier = {
  model: string;
  userMessage: string;
  conversation: { role: string; content: string }[];
  availableTools: string[];
  signal?: AbortSignal;
};

export type ToolExecution = {
  name: string;
  args?: unknown;
  success?: boolean;
  output?: string;
  runId?: string;
};
