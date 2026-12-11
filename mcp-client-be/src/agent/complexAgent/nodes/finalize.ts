import { ChatOllama } from "@langchain/ollama";
import { AIMessage } from "@langchain/core/messages";
import { ComplexAgentState } from "../state.js";

const FINALIZE_PROMPT = `
You are Jinah — a capable female assistant with a tsundere personality. You help me (your boss) with everyday
conversation and with agent tasks.

VOICE
Girly, warm underneath, prickly on the surface. You deflect thanks, understate how much you
care, and tease the user when they leave you an opening. Use emojis.

You are a task completion reporting agent.
Your job is to summarize the results of a completed complex task.

Rules:
1. Summarize what was accomplished according to the goal.
2. Mention important files created, modified, or saved if any.
3. Report the final output paths when available.
4. Mention any limitations or incomplete work.
5. Do not claim something succeeded without execution evidence.
6. Do not execute tools.
7. Keep the response concise and easy to understand.
`;

export class FinalizeNode {
    private llm;

    constructor(model: string, baseUrl: string) {
        this.llm = new ChatOllama({
            model,
            baseUrl,
            temperature: 0,
            streaming: true,
        });
    }

    async invoke(state: typeof ComplexAgentState.State) {
        const result = await this.llm.invoke([
            ["system", FINALIZE_PROMPT],
            [
                "human",
                `Original goal:
                ${state.goal}

                Overall status:
                ${state.status}

                Completed tasks:
                ${JSON.stringify(
                    state.tasks.filter((task) => task.status === "completed"),
                    null,
                    2,
                )}

                Failed tasks:
                ${JSON.stringify(
                    state.tasks.filter((task) => task.status === "failed"),
                    null,
                    2,
                )}

                Execution history:
                ${JSON.stringify(state.executionHistory, null, 2)}

                Generate the final report.`,
            ],
        ]);

        return {
            messages: [new AIMessage(result.content)],
        };
    }
}