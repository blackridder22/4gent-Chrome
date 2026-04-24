import { createOllama } from "ai-sdk-ollama";
import {
  defaultModelId,
  isModelId,
  isOllamaModelId,
  toOllamaModelName,
  type ModelId,
} from "@4gent/shared";

const ollama = createOllama({
  baseURL: process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434",
});

export function resolveModelId(modelId?: unknown): ModelId {
  if (isModelId(modelId)) {
    return modelId;
  }

  const configured = process.env.DEFAULT_MODEL_ID;

  if (isModelId(configured)) {
    return configured;
  }

  return defaultModelId;
}

export function resolveChatModel(modelId?: unknown) {
  const resolvedModelId = resolveModelId(modelId);

  if (isOllamaModelId(resolvedModelId)) {
    return {
      modelId: resolvedModelId,
      model: ollama(toOllamaModelName(resolvedModelId), {
        keep_alive: process.env.OLLAMA_KEEP_ALIVE ?? "10m",
      }),
    };
  }

  return {
    modelId: resolvedModelId,
    model: resolvedModelId,
  };
}
