import { ComplexAgentState } from "../state.js";

export function planRouter(state: typeof ComplexAgentState.State) {
  return state.planValid ? "selectNextTask" : "replanner";
}