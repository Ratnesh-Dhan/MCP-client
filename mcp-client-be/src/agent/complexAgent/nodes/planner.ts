import { ChatOllama } from "@langchain/ollama";
import { z } from "zod";
import { AgentTask, ComplexAgentState } from "../state.js";

const taskSchema = z.object({
  tasks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string(),
      successCriteria: z.array(z.string()),
      dependsOn: z.array(z.string()),
    }),
  ),
});

const PLANNER_PROMPT = `
You are a task planning agent.

Break the user's goal into a sequence of small, executable tasks.

Rules:
1. Create clear, actionable tasks.
2. Each task must have measurable success criteria.
3. Identify dependencies using task IDs.
4. Tasks should be small enough to execute independently.
5. Avoid unnecessary tasks.
6. Do not execute tools or perform the requested work.
7. Ensure task IDs are unique.
8. Order tasks logically.
9. Do not create circular dependencies.
10. Return an empty task list only if the goal is impossible to decompose.

Return structured output matching the provided schema.
`;

export class PlannerNode {
  private llm;

  constructor(model: string, baseUrl: string) {
    const ollama = new ChatOllama({ model, baseUrl, temperature: 0 });
    this.llm = ollama.withStructuredOutput(taskSchema);
  }

  async invoke(state: typeof ComplexAgentState.State) {
    const response = await this.llm.invoke([
      ["system", PLANNER_PROMPT],
      ["human", state.goal],
    ]);
    const tasks: AgentTask[] = response.tasks.map((task) => ({
      ...task,
      status: "pending",
      attempts: 0,
    }));

    return {
      tasks,
      currentTaskId: tasks[0]?.id ?? null,
      status: tasks.length > 0 ? ("executing" as const) : ("failed" as const),
    };
  }
}
