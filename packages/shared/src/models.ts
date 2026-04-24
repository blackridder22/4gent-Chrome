import { z } from "zod";

export const modelIds = [
  "ollama/llama3.2",
  "ollama/qwen3:4b",
  "ollama/phi3",
  "anthropic/claude-sonnet-4.6",
  "openai/gpt-5.4",
  "openai/gpt-5.4-mini",
  "google/gemini-3.1-pro-preview",
  "google/gemini-3.1-flash-lite-preview",
] as const;

export const modelIdSchema = z.enum(modelIds);

export type ModelId = (typeof modelIds)[number];

export const defaultModelId: ModelId = "ollama/llama3.2";

export const models: Array<{
  id: ModelId;
  label: string;
  description: string;
  provider: "ollama" | "gateway";
}> = [
  {
    id: "ollama/llama3.2",
    label: "Llama 3.2 Local",
    description: "Local Ollama model for no-cost testing",
    provider: "ollama",
  },
  {
    id: "ollama/qwen3:4b",
    label: "Qwen3 4B Local",
    description: "Small local reasoning model through Ollama",
    provider: "ollama",
  },
  {
    id: "ollama/phi3",
    label: "Phi-3 Local",
    description: "Small local model through Ollama",
    provider: "ollama",
  },
  {
    id: "anthropic/claude-sonnet-4.6",
    label: "Claude Sonnet 4.6",
    description: "Balanced reasoning and speed",
    provider: "gateway",
  },
  {
    id: "openai/gpt-5.4",
    label: "GPT-5.4",
    description: "General purpose reasoning",
    provider: "gateway",
  },
  {
    id: "openai/gpt-5.4-mini",
    label: "GPT-5.4 Mini",
    description: "Fast everyday tasks",
    provider: "gateway",
  },
  {
    id: "google/gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro",
    description: "Google pro model",
    provider: "gateway",
  },
  {
    id: "google/gemini-3.1-flash-lite-preview",
    label: "Gemini 3.1 Flash Lite",
    description: "Fast browser tasks",
    provider: "gateway",
  },
];

export function isModelId(value: unknown): value is ModelId {
  return modelIdSchema.safeParse(value).success;
}

export function isOllamaModelId(
  value: ModelId,
): value is Extract<ModelId, `ollama/${string}`> {
  return value.startsWith("ollama/");
}

export function toOllamaModelName(value: Extract<ModelId, `ollama/${string}`>) {
  return value.replace(/^ollama\//, "");
}
