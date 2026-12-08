import { ChatOllama } from "@langchain/ollama";
import { StateGraph, START, END } from "@langchain/langgraph";
import { PlannerNode } from "./nodes/planner.js";
import { executorNode } from "./nodes/executor.js";
import { ReplannerNode } from "./nodes/replanner.js";
import { validatePlan } from "./nodes/validatePlan.js";
import { VerifierNode } from "./nodes/verifier.js";
import { networkManager } from "../../lib/networkManager.js";
import { getCurrentNetwork } from "../../services/currentNetworkDB.js";
import { ComplexAgentState } from "./state.js";

export const buildComplexAgentGraph = async () => {

    const model = networkManager.getModel();
    const baseUrl = getCurrentNetwork()['url'];

    const verifierNode = new VerifierNode(model, baseUrl);
    const replannerNode = new ReplannerNode(model, baseUrl);
    const plannerNode = new PlannerNode(model, baseUrl);

    return (
        new StateGraph(ComplexAgentState)
            .addNode("planner", (state) => plannerNode.invoke(state))
            .addNode("validatePlan", (state) => validatePlan(state))
            .addNode("replanner", (state) => replannerNode.invoke(state))
            .addNode("executor", (state) => executorNode(state, model))
            .addNode("verifier", (state) => verifierNode.invoke(state))

            .addEdge(START, "planner")
            .addEdge("planner", "validatePlan")
            .addConditionalEdges("validatePlan", planRouter, {
                replanner: "replanner",
                executor: "executor"
            })
            .addEdge("replanner", "validatePlan")
            .addEdge("executor", "verifier")
            .addConditionalEdges("verifier", verifyRouter, {
                executor: "executor",
                [END]: END
            })
            .compile()

    )

}