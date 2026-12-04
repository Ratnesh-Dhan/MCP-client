// Identify the current task.
// Bind the enabled MCP tools.
// Ask Ollama to perform that task.
// Execute one tool call at a time.
// Record every execution.
// Return the result for verification.

import { AIMessage } from "@langchain/core/messages";
import { getMainAgentTools } from "../../tools.js";
import { ComplexAgentState } from "../state.js";
import { createOllamaModel } from "../../nodes/llm.js";

export const executorNode = async (
  state: typeof ComplexAgentState.State,
  modelName: string,
) => {
  const task = state.tasks.find((task) => task.id === state.currentTaskId);

  if (!task) {
    return { status: "failed" as const };
  }

  const tools = await getMainAgentTools();
  const llm = await createOllamaModel(modelName, tools);

  const response = await llm.invoke([
    [
      "system",
      `You are an execution agent.
      
      Your responsibility is to execute ONE task from a larger plan.
      
      Rules:
      - Work only on the provided task.
      - Use available tools when necessary.
      - Make only one tool call per response.
      - Do not attempt unrelated tasks.
      - Do not claim success without evidence.
      - If you need another tool call, make that call in a subsequent execution.
      - If no tool is needed, explain what you accomplished.`,
    ],
    [
      "human",
      `Overall goal: ${state.goal}
      
      Current task:
      ${task.title}
      
      Description:
      ${task.description}
      
      Success criteria:
      ${task.successCriteria.join("\n")}
      
      Previous execution history:
      ${JSON.stringify(state.executionHistory.slice(-5), null, 2)}`,
    ],
  ]);

  const aiMessage = response as AIMessage;
  const toolCall = aiMessage.tool_calls?.[0];

  if (!toolCall) {
    return {
      messages: [aiMessage],
      tasks: state.tasks.map((t) =>
        t.id === task.id ? { ...t, result: String(aiMessage.content) } : t,
      ),
    };
  }

  const selectedTool = tools.find((tool) => tool.name === toolCall.name);

  if (!selectedTool) throw new Error(`Unknown tool: ${toolCall.name}`);

  const startedAt = new Date().toISOString();
  try {
    const result = await selectedTool.invoke(toolCall.args);
    const completedAt = new Date().toISOString();

    return {
      executionHistory: [
        {
          taskId: task.id,
          toolName: toolCall.name,
          toolArgs: toolCall.args,
          status: "success" as const,
          result: String(result),
          startedAt,
          completedAt,
        },
      ],
      messages: [aiMessage],
    };
  } catch (error) {
    const completedAt = new Date().toISOString();
    return {
      executionHistory: [
        {
          taskId: task.id,
          toolName: toolCall.name,
          toolArgs: toolCall.args,
          status: "failed" as const,
          error: error instanceof Error ? error.message : String(error),
          startedAt,
          completedAt,
        },
      ],
    };
  }
};
