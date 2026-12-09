import { AIMessage } from "@langchain/core/messages";
import { AgentState } from "../state.js";
import { END } from "@langchain/langgraph";

export function routeAfterLLM(state: typeof AgentState.State) {
    const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
    if (lastMessage.tool_calls?.length) {
      const wantsWebResearch = lastMessage.tool_calls.some(
        (tc) => tc.name === "webResearch",
      );
      if (wantsWebResearch) return "webResearch";
      return "tools";
    }
    // If model describe a plan but did not call a tool.
    // const isPlan = looksLikePlan(lastMessage.content);

    // if model gave empty response while planning
    const content =
      typeof lastMessage.content === "string"
        ? lastMessage.content.trim()
        : JSON.stringify(lastMessage.content).trim();
    const isEmptyResponse = content.length === 0;

    // if ((isPlan || isEmptyResponse) && state.planRetryCount < 2) {  // I am stopping is plan . because it fireing on evry normal talk or where tool is not needed.
    if (isEmptyResponse && state.planRetryCount < 2) {
      return "recoverFromPlan";
    }
    return END;
  }