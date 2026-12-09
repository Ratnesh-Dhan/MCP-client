import { END } from "@langchain/langgraph";
import { ComplexAgentState } from "../state.js";

export function replannerRouter(state: typeof ComplexAgentState.State) {
  return state.status === "failed" ? END : "validatePlan";
}