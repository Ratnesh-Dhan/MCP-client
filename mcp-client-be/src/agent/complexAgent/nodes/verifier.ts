import { ChatOllama } from "@langchain/ollama";
import { z } from "zod";
import { ComplexAgentState } from "../state.js";
import { getMainAgentTools } from "../../tools.js";
import { LangGraphRunnableConfig } from "@langchain/langgraph";

const verificationSchema = z.object({
  verified: z.boolean(),
  reason: z.string(),
  missingCriteria: z.array(z.string()),
});

const VERIFIER_PROMPT = `
  You are a task verification agent.
  
  Determine whether the current task has been successfully completed.
  
  Rules:
  - Treat successful tool results as primary evidence.
  - Do not assume a tool failed based on the executor's natural-language response.
  - Never claim a tool operation succeeded unless its execution record confirms success.
  - If all required tool operations succeeded and their results satisfy the criteria, mark the task verified.
  `;
// 1. Evaluate every success criterion.
// 2. Use execution results as evidence.
// 3. Never assume success based on an agent's claims.
// 4. If evidence is insufficient, mark the task as unverified.
// 5. Explain missing criteria clearly.

export class VerifierNode {
  private llm;
  constructor(model: string, baseUrl: string) {
    this.llm = new ChatOllama({ model, baseUrl, temperature: 0 }).withStructuredOutput(
      verificationSchema,
    );
  }

  async invoke(state: typeof ComplexAgentState.State, config: LangGraphRunnableConfig) {
    console.log("COMPLEX AGENT LOGGER: Verifying executed task.")
    const task = state.tasks.find((t) => t.id === state.currentTaskId);
    if (!task) {
      return { status: "failed" as const };
    }

    const history = state.executionHistory.filter(
      (record) => record.taskId === task.id,
    );

    const result = await this.llm.invoke([
      ["system", VERIFIER_PROMPT],
      [
        "human",
        `Task: ${task.title}
      
      Description: ${task.description}
      
      Success criteria:
      ${task.successCriteria.join("\n")}
      
      Task execution result:
      ${task.result ?? "No task result recored."}

      Tool execution evidence:
      ${JSON.stringify(history, null, 2)}
      
      Determine whether the task is complete.
      Verify using the tool execution evidence.
      Do not claim that filesystem access is unavailable if a tool successfully performed the operation.
      `,
      ],
    ]);

    const tasks = state.tasks.map((t) =>
      t.id === task.id
        ? {
          ...t,
          status: result.verified
            ? ("completed" as const)
            : ("failed" as const),
          attempts: result.verified ? t.attempts : t.attempts + 1,
          verificationNote: result.reason,
          error: result.verified
            ? undefined
            : result.missingCriteria.join("\n"),
        }
        : t,
    );

    // Helper logs
    console.log("[VERIFIER] Task:", task.id);
    console.log("[VERIFIER] Attempts:", task.attempts);
    console.log("[VERIFIER] Task result:", task.result);
    console.log("[VERIFIER] Verified:", result.verified);
    console.log("[VERIFIER] Reason:", result.reason);
    console.log("[VERIFIER] Missing:", result.missingCriteria);
    // Helper logs ends here

    config.writer?.({
      type: "task_verified",
      taskId: task.id,
      title: task.title,
      status: result.verified ? "completed" : "failed",
      reason: result.reason,
      missingCriteria: result.missingCriteria,
    });
    return {
      tasks,
      // status: result.verified ? ("executing" as const) : ("failed" as const),
      status: "executing" as const,
    };
  }
}
