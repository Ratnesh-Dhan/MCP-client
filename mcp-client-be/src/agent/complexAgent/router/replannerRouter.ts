import { END } from "@langchain/langgraph";
import { ComplexAgentState } from "../state.js";

export function replannerRouter(state: typeof ComplexAgentState.State) {
  if (state.replanCount > 3) {
    return "finalize";
  }
  return state.status === "failed" ? END : "validatePlan";
}