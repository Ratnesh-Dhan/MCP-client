import { END } from "@langchain/langgraph";
import { ComplexAgentState } from "../state.js";

export function nextTaskRouter(state: typeof ComplexAgentState.State) {
  if (state.status === "completed") return END;

  if (state.currentTaskId) return "executor";

  return "replanner";
}