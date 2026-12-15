import { ChatOllama } from "@langchain/ollama";
import { z } from "zod";
import { ComplexAgentState } from "../state.js";
import { LangGraphRunnableConfig } from "@langchain/langgraph";

const replanSchema = z.object({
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

const REPLANNER_PROMPT = `
You are a task replanning agent.

Revise the remaining tasks to achieve the original goal.

Rules:
1. Preserve already completed tasks.
2. Do not repeat successfully completed work.
3. Fix tasks that failed or were blocked.
4. Consider previous execution errors.
5. Create actionable tasks with measurable success criteria.
6. Maintain valid task dependencies.
7. Do not execute tools.
`;

export class ReplannerNode {
  private llm;

  constructor(model: string, baseUrl: string) {
    this.llm = new ChatOllama({
      model,
      baseUrl: baseUrl,
      temperature: 0,
    }).withStructuredOutput(replanSchema);
  }

  async invoke(state: typeof ComplexAgentState.State, config: LangGraphRunnableConfig) {
    console.log("COMPLEX AGENT LOGGER: Replanning, revised tasks")
    if (state.replanCount >= 2) {
      return { status: "failed" as const };
    }
    const response = await this.llm.invoke([
      ["system", REPLANNER_PROMPT],
      [
        "human",
        `Original goal:
      ${state.goal}
      
      Current tasks:
      ${JSON.stringify(state.tasks, null, 2)}
      
      Execution history:
      ${JSON.stringify(state.executionHistory, null, 2)}
      
      Create a revised task list.`,
      ],
    ]);

    const completedTasks = state.tasks.filter((t) => t.status === "completed");
    const remainingTasks = response.tasks
      .filter((t) => !completedTasks.some((completed) => completed.id === t.id))
      .map((task) => {
        const previousTask = state.tasks.find(
          (previous) => previous.id === task.id,
        );

        return {
          ...task,
          status: "pending" as const,
          attempts: previousTask?.attempts ?? 0,
        };
      });
    // .map((task) => ({
    //   ...task,
    //   status: "pending" as const,
    //   attempts: 0,
    // }));

    const tasks = [...completedTasks, ...remainingTasks];

    config.writer?.({ type: "replanned", tasks });
    return {
      tasks,
      // currentTaskId: remainingTasks[0]?.id ?? null,
      currentTaskId: null,
      replanCount: state.replanCount + 1,
      status: tasks.every((t) => t.status === "completed")
        ? ("completed" as const)
        : ("executing" as const),
    };
  }
}
