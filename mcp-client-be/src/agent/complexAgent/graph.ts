import { StateGraph, START, END } from "@langchain/langgraph";
import { PlannerNode } from "./nodes/planner.js";
import { executorNode } from "./nodes/executor.js";
import { ReplannerNode } from "./nodes/replanner.js";
import { validatePlan } from "./nodes/validatePlan.js";
import { VerifierNode } from "./nodes/verifier.js";
import { networkManager } from "../../lib/networkManager.js";
import { getCurrentNetwork } from "../../services/currentNetworkDB.js";
import { ComplexAgentState } from "./state.js";
import { selectNextTask } from "./nodes/selectNextTask.js";
import { verifyRouter } from "./router/verifyRouter.js";
import { nextTaskRouter } from "./router/nextTaskRouter.js";
import { planRouter } from "./router/planRouter.js";
import { replannerRouter } from "./router/replannerRouter.js";
import { FinalizeNode } from "./nodes/finalize.js";

export const buildComplexAgentGraph = async () => {
    const model = networkManager.getModel();
    const baseUrl = getCurrentNetwork()['url'];

    const verifierNode = new VerifierNode(model, baseUrl);
    const replannerNode = new ReplannerNode(model, baseUrl);
    const plannerNode = new PlannerNode(model, baseUrl);
    const finalizeNode = new FinalizeNode(model, baseUrl);

    return (
        new StateGraph(ComplexAgentState)
            .addNode("planner", (state, config) => plannerNode.invoke(state, config))
            .addNode("validatePlan", (state) => validatePlan(state))
            .addNode("replanner", (state, config) => replannerNode.invoke(state, config))
            .addNode("executor", (state, config) => executorNode(state, model, config))
            .addNode("verifier", (state, config) => verifierNode.invoke(state, config))
            .addNode("selectNextTask", (state) => selectNextTask(state))
            .addNode("finalize", (state) => finalizeNode.invoke(state))

            .addEdge(START, "planner")
            .addEdge("planner", "validatePlan")
            .addConditionalEdges("validatePlan", planRouter, {
                replanner: "replanner",
                selectNextTask: "selectNextTask",
            })
            .addConditionalEdges("replanner", replannerRouter, {
                validatePlan: "validatePlan",
                finalize: "finalize",
                [END]: END,
            })
            .addEdge("executor", "verifier")
            .addConditionalEdges("verifier", verifyRouter, {
                selectNextTask: "selectNextTask",
                executor: "executor",
                replanner: "replanner",
                [END]: END
            })
            .addConditionalEdges("selectNextTask", nextTaskRouter, {
                executor: "executor",
                replanner: "replanner",
                finalize: "finalize",
            })
            .addEdge("finalize", END)
            .compile()

    )

}