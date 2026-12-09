import { AgentState } from "../state.js";
import { getHumanMessageIndices } from "../supports/trimMessages.js";

export   function routeAfterSummaryCheck(state: typeof AgentState.State) {
    const humanMessageIndices = getHumanMessageIndices(state.messages);
    if (
      humanMessageIndices.length - state.summarizedLastHumanMessageCount >=
      4
    ) {
      return "summarize";
    }
    return "llm";
  }