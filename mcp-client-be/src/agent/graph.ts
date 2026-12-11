// import { ToolNode, toolsCondition } from "@langchain/langgraph/prebuilt";
import { StateGraph, START, END } from "@langchain/langgraph";
import { AgentState } from "./state.js";
import { getMainAgentTools } from "./tools.js";
import { createOllamaModel } from "./nodes/llm.js";
import { buildAgentGraphType } from "../types/allTypes.js";
import { getCurrentNetwork } from "../services/currentNetworkDB.js";
import { webAgentGraph } from "./subgraphs/webAgent/graph.js";
import { webResearchTool } from "./subgraphs/asTools/webAgentTool.js";
import {
  AIMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from "@langchain/core/messages";
import { MCPToolNode } from "./nodes/MCPToolNode.js";
import { main_prompt } from "../lib/prompts.js";
import { createSummaryModel, summarizeNode } from "./nodes/summary.js";
import { looksLikePlan, recoveryFromPlanOnly } from "./nodes/recoveryNode.js";
import {
  getHumanMessageIndices,
  trimMessages,
} from "./supports/trimMessages.js";
import { networkManager } from "../lib/networkManager.js";
import Classifier from "./router/classifier.js";
import { routeAfterLLM } from "./router/routeAfterLlm.js";
import { routeAfterSummaryCheck } from "./router/routeAfterSummaryCheck.js";
import { buildComplexAgentGraph } from "./complexAgent/graph.js";

export async function buildAgentGraph({ checkpointer }: buildAgentGraphType) {
  const tools = await getMainAgentTools();
  const model = networkManager.getModel();
  const llmWithTools = await createOllamaModel(model, [
    ...tools,
    webResearchTool,
  ]);
  // Intention Classifier initialization
  const classifier = await Classifier.create(model);

  // Summarizer initialization
  const summarizerModel = await createSummaryModel(model);

  async function llmNode(state: typeof AgentState.State) {
    console.log("LANGGRAPH: Calling Ollama");
    // Context History (below)
    const trimmedMessages = trimMessages(state);
    const systemPrompt = new SystemMessage(main_prompt);
    const summaryPrompt = new SystemMessage(`
      Previous conversation summary:
      ${state.summary || "No previous conversation summary."}
      `);
    const toolHistoryPrompt = new SystemMessage(`
        Recent tool executions:
        ${JSON.stringify(state.toolHistory.slice(-10), null, 2)}
      `);

    const fullPromptArray = [
      systemPrompt,
      summaryPrompt,
      toolHistoryPrompt,
      ...trimmedMessages,
    ];
    try {
      const responseMessage = await llmWithTools.invoke(fullPromptArray); //state.messages
      console.log("LANGGRAPH: Ollama response: ", responseMessage.content);
      console.log(
        "LANGGRAPH: Tool calls: ",
        JSON.stringify(responseMessage.tool_calls, null, 2),
      );
      console.log("LANGGRAPH: Message count: ", state.messages.length);

      return {
        messages: [responseMessage],
        llmCalls: 1,
      };
    } catch (error) {
      console.log(`[LLM Invoke ERROR ${error}`);
      return {
        messages: [],
      };
    }
  }

  const webSearchAgent = await webAgentGraph(model, getCurrentNetwork()["url"]);

  // const toolNode = new ToolNode(tools, {
  //   handleToolErrors: true,
  // });
  const mcpToolNode = new MCPToolNode(tools);

  // Complex Graph initialization
  const complexGraph = await buildComplexAgentGraph();

  return (
    new StateGraph(AgentState)
      .addNode("complex", async (state, config) => {
        const lastUserMessage = [...state.messages]
          .reverse()
          .find((message) => message instanceof HumanMessage);

        if (!lastUserMessage) {
          throw new Error("No user message found for complex execution.");
        }

        const goal =
          typeof lastUserMessage.content === "string"
            ? lastUserMessage.content
            : JSON.stringify(lastUserMessage.content);

        const result = await complexGraph.invoke(
          {
            goal,
            messages: state.messages.slice(-6),
          },
          config,
        );

        const taskSummary = result.tasks
          .map(
            (task) =>
              `- ${task.title}: ${task.status}\n  ${task.result ?? task.error ?? ""}`,
          )
          .join("\n");

        return {
          messages: [
            new AIMessage({
              content:
                result.status === "completed"
                  ? `Task completed.\n\n${taskSummary}`
                  : `Task execution ${result.status}.\n\n${taskSummary}`,
            }),
          ],
        };
      }) // This node is used to handle the complex requests
      .addNode("maybeSummarize", (state) => state)
      .addNode("summarize", (state, config) =>
        summarizeNode(state, summarizerModel, config),
      )
      .addNode("llm", llmNode)
      .addNode("tools", mcpToolNode.invoke.bind(mcpToolNode))
      // .addNode("tools", (state) => mcpToolNode.invoke(state))
      .addNode("webResearch", async (state) => {
        console.log("Node webResearch");
        const lastMessage = state.messages[
          state.messages.length - 1
        ] as AIMessage;
        const call = lastMessage.tool_calls!.find(
          (tc) => tc.name === "webResearch",
        );
        if (!call) {
          throw new Error(
            "webResearch node reached without a webResearch call.",
          );
        }

        if (!call.id) {
          throw new Error(
            "Invalid webResearch tool call: missing tool_call_id.",
          );
        }
        const task = (call.args as { task: string }).task;
        console.log("TASK::: ", task);
        try {
          const response = await webSearchAgent.invoke({
            task: task,
          });
          console.log(response);
          return {
            messages: [
              new ToolMessage({
                tool_call_id: call.id,
                content: response.result,
              }),
            ],
            toolHistory: [
              {
                toolCallId: call.id,
                tool: call.name,
                args: call.args,
                success: true,
              },
            ],
            planRetryCount: 0,
          };
        } catch (error) {
          return {
            messages: [
              new ToolMessage({
                tool_call_id: call.id,
                content:
                  error instanceof Error
                    ? error.message
                    : JSON.stringify(error),
              }),
            ],
            toolHistory: [
              {
                toolCallId: call.id,
                tool: "webResearch",
                args: call.args,
                success: false,
                error:
                  error instanceof Error
                    ? error.message
                    : JSON.stringify(error),
              },
            ],
            planRetryCount: 0,
          };
        }
      })
      .addNode("recoverFromPlan", recoveryFromPlanOnly)

      // .addEdge(START, "llm")
      .addConditionalEdges(START, classifier.entryPointClassifier.bind(classifier), {
        complex: "complex",
        simple: "maybeSummarize",
      })
      // .addEdge(START, "maybeSummarize")
      .addEdge("complex", END)

      .addConditionalEdges("maybeSummarize", routeAfterSummaryCheck, {
        summarize: "summarize",
        llm: "llm",
      })
      .addEdge("summarize", "llm")

      .addConditionalEdges("llm", routeAfterLLM, {
        tools: "tools",
        webResearch: "webResearch",
        recoverFromPlan: "recoverFromPlan",
        [END]: END,
      })

      .addEdge("tools", "llm")
      .addEdge("webResearch", "llm")
      .addEdge("recoverFromPlan", "llm")

      .compile({ checkpointer })
  );
}
