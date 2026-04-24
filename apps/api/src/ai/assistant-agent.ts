import { ToolLoopAgent } from "ai";
import { defaultModelId } from "@4gent/shared";

export const assistantAgent = new ToolLoopAgent({
  model: process.env.DEFAULT_MODEL_ID ?? defaultModelId,
  instructions:
    "You are 4gent, a concise AI assistant for a Chrome side panel. Tool support will be added after the first streaming chat slice.",
  tools: {},
});
