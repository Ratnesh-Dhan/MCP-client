import { ComplexAgentState } from "../state.js";

export function nextTaskRouter(state: typeof ComplexAgentState.State) {
  if (state.status === "completed") return "finalize";

  if (state.currentTaskId) return "executor";

  return "finalize"; //"replanner"
}