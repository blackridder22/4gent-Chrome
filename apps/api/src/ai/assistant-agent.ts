import { ToolLoopAgent } from "ai";
import { resolveChatModel } from "./gateway";

const defaultModel = resolveChatModel();

export const assistantAgent = new ToolLoopAgent({
  model: defaultModel.model,
  instructions:
    "You are 4gent, a concise AI assistant for a Chrome side panel. Tool support will be added after the first streaming chat slice.",
  tools: {},
});
