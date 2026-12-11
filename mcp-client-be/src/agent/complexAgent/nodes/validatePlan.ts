import { ComplexAgentState } from "../state.js";

export async function validatePlan(state: typeof ComplexAgentState.State) {
  console.log("COMPLEX AGENT LOGGER: Valid/invalid, validation errors")
  const { tasks } = state;
  const errors: string[] = [];

  if (!tasks.length) {
    errors.push("The planner returned an empty task list.");
  }

  const taskIds = new Set(tasks.map((task) => task.id));

  if (taskIds.size !== tasks.length) {
    errors.push("Duplicate task IDs detected.");
  }

  for (const task of tasks) {
    if (!task.title.trim() || !task.description.trim()) {
      errors.push(`Task ${task.id} has missing information.`);
    }

    if (!task.successCriteria.length) {
      errors.push(`Task ${task.id} has no success criteria.`);
    }

    for (const dependency of task.dependsOn) {
      if (!taskIds.has(dependency)) {
        errors.push(
          `Task ${task.id} depends on nonexistent task ${dependency}.`,
        );
      }
    }
  }

  // Detect circular dependencies using DFS.
  const visited = new Set<string>();
  const visiting = new Set<string>();

  function hasCycle(taskId: string): boolean {
    if (visiting.has(taskId)) return true;
    if (visited.has(taskId)) return false;

    visiting.add(taskId);

    const task = tasks.find((t) => t.id === taskId);

    for (const dependency of task?.dependsOn ?? []) {
      if (hasCycle(dependency)) return true;
    }

    visiting.delete(taskId);
    visited.add(taskId);

    return false;
  }

  for (const task of tasks) {
    if (hasCycle(task.id)) {
      errors.push("Circular task dependencies detected.");
      break;
    }
  }

  return {
    planErrors: errors,
    planValid: errors.length === 0,
    status: errors.length ? ("failed" as const) : ("executing" as const),
  };
}
