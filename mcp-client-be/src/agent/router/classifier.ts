import { ChatOllama } from "@langchain/ollama";
import { AgentState } from "../state.js";
import { getCurrentNetwork } from "../../services/currentNetworkDB.js";
import z from "zod";
import { CLASSIFIER_PROMPT } from "../../lib/prompts.js";

const classificationSchema = z.object({
  type: z
    .enum(["complex", "simple"])
    .describe("Classify whether the request is 'complex' or 'simple'."),
});

class Classifier {
  private model: ChatOllama;
  private llm;

  constructor(model: string, baseUrl: string) {
    this.model = new ChatOllama({
      model,
      baseUrl: baseUrl,
      temperature: 0,
    });
    this.llm = this.model.withStructuredOutput(classificationSchema);
  }

  // Factory helper if getCurrentNetwork() is async
  static async create(modelName: string): Promise<Classifier> {
    const network = getCurrentNetwork()["url"];
    if (!network) {
      throw new Error("Current network URL is not available.");
    }
    return new Classifier(modelName, network);
  }
  // This is router entry point will be used on the addConditionalEdges or addEdge
  async entryPointClassifier(state: typeof AgentState.State) {
    // const lastMessage = state.messages[state.messages.length - 1];

    try {

      // llm run with output schema
      const result = await this.llm.invoke([
        ["system", CLASSIFIER_PROMPT],
        ...state.messages.slice(-6),
      ]);

      return result.type === "complex" ? "complex" : "simple";
    } catch (error) {
      console.log("Error on Classifier")
      return "simple";
    }
  }
}

export default Classifier;
