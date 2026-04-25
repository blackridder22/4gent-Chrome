import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { moonshotai } from "@ai-sdk/moonshotai";
import { openai } from "@ai-sdk/openai";
import { perplexity } from "@ai-sdk/perplexity";
import { xai } from "@ai-sdk/xai";
import { createOllama } from "ai-sdk-ollama";
import {
  defaultModelId,
  getModelProvider,
  isModelId,
  toNativeModelName,
  type ModelId,
} from "@4gent/shared";

const ollama = createOllama({
  baseURL: envOrDefault(process.env.OLLAMA_BASE_URL, "http://127.0.0.1:11434"),
});

function envOrDefault(value: string | undefined, fallback: string) {
  return value?.trim() || fallback;
}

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
  const nativeModelName = toNativeModelName(resolvedModelId);

  switch (getModelProvider(resolvedModelId)) {
    case "ollama":
      return {
        modelId: resolvedModelId,
        model: ollama(nativeModelName, {
          keep_alive: envOrDefault(process.env.OLLAMA_KEEP_ALIVE, "10m"),
        }),
      };
    case "openai":
      return { modelId: resolvedModelId, model: openai(nativeModelName) };
    case "google":
      return { modelId: resolvedModelId, model: google(nativeModelName) };
    case "anthropic":
      return { modelId: resolvedModelId, model: anthropic(nativeModelName) };
    case "perplexity":
      return { modelId: resolvedModelId, model: perplexity(nativeModelName) };
    case "moonshotai":
      return { modelId: resolvedModelId, model: moonshotai(nativeModelName) };
    case "xai":
      return { modelId: resolvedModelId, model: xai(nativeModelName) };
  }
}
