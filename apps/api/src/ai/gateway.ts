import { defaultModelId, isModelId, type ModelId } from "@4gent/shared";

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
