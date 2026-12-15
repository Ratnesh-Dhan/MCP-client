import { ChatOllama } from "@langchain/ollama";
import { z } from "zod";
import { AgentTask, ComplexAgentState } from "../state.js";
import { LangGraphRunnableConfig } from "@langchain/langgraph";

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
11. Group related operations that modify or create the same output file
   into a single task.
12. If the goal requires one final file, create, populate, and save
   that file within the same task.
13. Do not create intermediate files unless explicitly requested
    or technically necessary.
14. Separate data preparation from final artifact creation.
    For example, extracting image metadata should be a separate task,
    but creating, populating, and saving the Excel workbook should
    be one task.
15. Avoid splitting a single file's lifecycle into multiple tasks.

Return structured output matching the provided schema.
`;

export class PlannerNode {
  private llm;

  constructor(model: string, baseUrl: string) {
    const ollama = new ChatOllama({ model, baseUrl, temperature: 0 });
    this.llm = ollama.withStructuredOutput(taskSchema);
  }

  async invoke(state: typeof ComplexAgentState.State, config: LangGraphRunnableConfig) {
    console.log("COMPLEX AGENT LOGGER: Planning started, generated tasks")
    const response = await this.llm.invoke([
      ["system", PLANNER_PROMPT],
      ["human", state.goal],
    ]);
    const tasks: AgentTask[] = response.tasks.map((task) => ({
      ...task,
      status: "pending",
      attempts: 0,
    }));
    console.log("COMPLEX AGENT: Tasks => ", tasks)

    // Sending custom event
    config.writer?.({
      type: "plan_created",
      tasks,
    });

    return {
      tasks,
      currentTaskId: tasks[0]?.id ?? null,
      status: tasks.length > 0 ? ("executing" as const) : ("failed" as const),
    };
  }
}
