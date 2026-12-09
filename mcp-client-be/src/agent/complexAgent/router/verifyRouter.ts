import { END } from "@langchain/langgraph";
import { ComplexAgentState } from "../state.js";

const MAX_TASK_ATTEMPTS = 2;

export function verifyRouter(state: typeof ComplexAgentState.State) {
  const currentTask = state.tasks.find(
    (task) => task.id === state.currentTaskId,
  );

  if (!currentTask) return END;

  // Current task succeeded
  if (currentTask.status === "completed") {
    return "selectNextTask";
  }

  // Current task failed, but can be retried
  if (
    currentTask.status === "failed" &&
    currentTask.attempts < MAX_TASK_ATTEMPTS
  ) {
    return "executor";
  }

  // Retry limit reached
  return "replanner";
}