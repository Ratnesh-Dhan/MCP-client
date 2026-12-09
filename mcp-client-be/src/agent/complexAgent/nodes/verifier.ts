import { ChatOllama } from "@langchain/ollama";
import { z } from "zod";
import { ComplexAgentState } from "../state.js";

const verificationSchema = z.object({
  verified: z.boolean(),
  reason: z.string(),
  missingCriteria: z.array(z.string()),
});

const VERIFIER_PROMPT = `
  You are a task verification agent.
  
  Determine whether the current task has been successfully completed.
  
  Rules:
  1. Evaluate every success criterion.
  2. Use execution results as evidence.
  3. Never assume success based on an agent's claims.
  4. If evidence is insufficient, mark the task as unverified.
  5. Explain missing criteria clearly.
  `;

export class VerifierNode {
  private llm;
  constructor(model: string, baseUrl: string) {
    this.llm = new ChatOllama({ model, baseUrl, temperature: 0 }).withStructuredOutput(
      verificationSchema,
    );
  }

  async invoke(state: typeof ComplexAgentState.State) {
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
      
      Execution history:
      ${JSON.stringify(history, null, 2)}
      
      Determine whether the task is complete.`,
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
          result: result.reason,
          error: result.verified
            ? undefined
            : result.missingCriteria.join("\n"),
        }
        : t,
    );

    return {
      tasks,
      // status: result.verified ? ("executing" as const) : ("failed" as const),
      status: "executing" as const,
    };
  }
}
