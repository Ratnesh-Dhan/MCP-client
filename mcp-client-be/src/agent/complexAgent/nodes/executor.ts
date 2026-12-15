// Identify the current task.
// Bind the enabled MCP tools.
// Ask Ollama to perform that task.
// Execute the task in a loop until it is completed or failed.
// Record every execution.
// Return the result for verification.

import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { isGraphInterrupt, LangGraphRunnableConfig } from "@langchain/langgraph";
import { getMainAgentTools } from "../../tools.js";
import { ComplexAgentState } from "../state.js";
import { createOllamaModel } from "../../nodes/llm.js";

const MAX_TOOL_ROUNDS = 12;

export const executorNode = async (
  state: typeof ComplexAgentState.State,
  modelName: string,
  config: LangGraphRunnableConfig,
) => {
  const task = state.tasks.find((task) => task.id === state.currentTaskId);

  if (!task) {
    return { status: "failed" as const };
  }

  const tools = await getMainAgentTools();
  const llm = await createOllamaModel(modelName, tools);

  const systemPrompt = `
You are an execution agent.

Your responsibility is to complete ONE task from a larger plan.

Rules:
- Work only on the provided task.
- Use available tools when necessary.
- Execute tools sequentially.
- You may require multiple tool calls to complete the task.
- Examine tool results before deciding the next action.
- Do not attempt unrelated tasks.
- Do not claim success without evidence.
- Once the task is complete, provide a concise summary.
- If the task cannot be completed, explain why.
`;

  const humanPrompt = `
Overall goal: ${state.goal}

Current task:
${task.title}

Description:
${task.description}

Success criteria:
${task.successCriteria.join("\n")}

Previous execution history:
${JSON.stringify(state.executionHistory.slice(-10), null, 2)}
`;

  // Local conversation for the execution loop.
  const conversation = [
    ["system", systemPrompt],
    // ...state.messages.slice(-10),
    ["human", humanPrompt],
  ] as any[];

  const generatedMessages: (AIMessage | ToolMessage)[] = [];
  const executionHistory = [];

  let finalResult = "";
  let executionLimitReached = true;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await llm.invoke(conversation);
    const aiMessage = response as AIMessage;

    conversation.push(aiMessage);
    generatedMessages.push(aiMessage);

    const toolCalls = aiMessage.tool_calls ?? [];

    // No more tool calls: executor considers the task ready for verification.
    if (toolCalls.length === 0) {
      finalResult =
        typeof aiMessage.content === "string"
          ? aiMessage.content
          : JSON.stringify(aiMessage.content);
      executionLimitReached = false;
      break;
    }
    // Execute tool calls sequentially
    for (const toolCall of toolCalls) {
      const selectedTool = tools.find((tool) => tool.name === toolCall.name);

      const startedAt = new Date().toISOString();

      let toolResult: string;
      let success = false;

      try {
        if (!selectedTool) {
          throw new Error(`Unknown tool: ${toolCall.name}`);
        }
        const result = await selectedTool.invoke(toolCall.args);

        toolResult =
          typeof result === "string"
            ? result
            : (JSON.stringify(result) ?? String(result));

        success = true;
      } catch (error) {
        // Never swallow LangGraph approval interrupts.
        if (isGraphInterrupt(error)) {
          throw error;
        }
        toolResult = error instanceof Error ? error.message : String(error);
      }
      const completedAt = new Date().toISOString();
      console.log("Task ID: ", task.id, " | ToolName : ", toolCall.name);
      executionHistory.push({
        taskId: task.id,
        toolName: toolCall.name,
        toolArgs: toolCall.args,
        status: success ? ("success" as const) : ("failed" as const),
        ...(success ? { result: toolResult } : { error: toolResult }),
        startedAt,
        completedAt,
      });

      const toolMessage = new ToolMessage({
        content: toolResult,
        tool_call_id: toolCall.id!,
        name: toolCall.name,
      });

      conversation.push(toolMessage);
      generatedMessages.push(toolMessage);
    }
  }

  if (executionLimitReached) {
    finalResult = `Execution stopped after reaching the maximum limit of ${MAX_TOOL_ROUNDS} tool rounds. Task requires further execution.`;
  }

  config.writer?.({
    type: "task_update",
    taskId: task.id,
    title: task.title,
    status: "in_progress",
    result: finalResult,
    executionLimitReached
  });

  return {
    messages: generatedMessages,
    executionHistory,
    tasks: state.tasks.map((t) =>
      t.id === task.id
        ? {
          ...t,
          status: "in_progress" as const,
          result: finalResult,
          error: executionLimitReached ? finalResult : undefined,
        }
        : t,
    ),
  };
};
