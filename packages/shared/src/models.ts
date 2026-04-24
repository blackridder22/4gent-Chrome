import { z } from "zod";

export const modelIds = [
  "anthropic/claude-sonnet-4.6",
  "openai/gpt-5.4",
  "openai/gpt-5.4-mini",
  "google/gemini-3.1-pro-preview",
  "google/gemini-3.1-flash-lite-preview",
] as const;

export const modelIdSchema = z.enum(modelIds);

export type ModelId = (typeof modelIds)[number];

export const defaultModelId: ModelId = "anthropic/claude-sonnet-4.6";

export const models: Array<{
  id: ModelId;
  label: string;
  description: string;
}> = [
  {
    id: "anthropic/claude-sonnet-4.6",
    label: "Claude Sonnet 4.6",
    description: "Balanced reasoning and speed",
  },
  {
    id: "openai/gpt-5.4",
    label: "GPT-5.4",
    description: "General purpose reasoning",
  },
  {
    id: "openai/gpt-5.4-mini",
    label: "GPT-5.4 Mini",
    description: "Fast everyday tasks",
  },
  {
    id: "google/gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro",
    description: "Google pro model",
  },
  {
    id: "google/gemini-3.1-flash-lite-preview",
    label: "Gemini 3.1 Flash Lite",
    description: "Fast browser tasks",
  },
];

export function isModelId(value: unknown): value is ModelId {
  return modelIdSchema.safeParse(value).success;
}
