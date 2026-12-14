import { ComplexAgentState } from "../state.js";

export function selectNextTask(
  state: typeof ComplexAgentState.State,
) {
  console.log("COMPLEX AGENT LOGGER: Selecting new task.")
  const allCompleted = state.tasks.every(
    (task) => task.status === "completed",
  );

  if (allCompleted) {
    return {
      status: "completed" as const,
      currentTaskId: null,
    };
  }

  const nextTask = state.tasks.find(
    (task) =>
      task.status === "pending" &&
      task.dependsOn.every((dependencyId) =>
        state.tasks.some(
          (dependency) =>
            dependency.id === dependencyId &&
            dependency.status === "completed",
        ),
      ),
  );

  return {
    currentTaskId: nextTask?.id ?? null,
  };
}