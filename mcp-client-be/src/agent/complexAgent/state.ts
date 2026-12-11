import { Annotation } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";

export interface AgentTask {
  id: string;
  title: string;
  description: string;
  successCriteria: string[];
  dependsOn: string[];

  status: "pending" | "in_progress" | "completed" | "failed" | "cancelled";

  attempts: number;
  result?: string;
  error?: string;
  verificationNote?: string;
}

export interface ExecutionRecord {
  taskId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;

  status: "success" | "failed";
  result?: string;
  error?: string;

  startedAt: string;
  completedAt: string;
}

export const ComplexAgentState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    default: () => [],
    reducer: (current, next) => [...current, ...next],
  }),

  goal: Annotation<string>(),

  tasks: Annotation<AgentTask[]>({
    default: () => [],
    reducer: (_, next) => next,
  }),

  currentTaskId: Annotation<string | null>({
    default: () => null,
    reducer: (_, next) => next,
  }),

  executionHistory: Annotation<ExecutionRecord[]>({
    default: () => [],
    reducer: (current, next) => [...current, ...next],
  }),

  status: Annotation<"planning" | "executing" | "completed" | "failed">({
    default: () => "planning",
    reducer: (_, next) => next,
  }),

  replanCount: Annotation<number>({
    default: () => 0,
    reducer: (_, next) => next,
  }),

  planErrors: Annotation<string[]>({
    default: () => [],
    reducer: (_, next) => next,
  }),

  planValid: Annotation<boolean>({
    default: () => false,
    reducer: (_, next) => next,
  }),
});
