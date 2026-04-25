import { z } from "zod";

export const cloudModelIds = [
  "openai/gpt-5.5",
  "openai/gpt-5.4",
  "openai/gpt-5.4-mini",
  "google/gemini-3.1-pro",
  "google/gemini-3-flash",
  "google/gemini-3.1-flash-lite",
  "anthropic/claude-opus-4-7",
  "anthropic/claude-sonnet-4-6",
  "anthropic/claude-haiku-4-5",
  "perplexity/sonar-deep-research",
  "perplexity/sonar-reasoning-pro",
  "perplexity/sonar-reasoning",
  "perplexity/sonar-pro",
  "perplexity/sonar",
  "moonshotai/kimi-k2.6",
  "moonshotai/kimi-k2.5",
  "moonshotai/kimi-k2",
  "moonshotai/kimi-k2-thinking",
  "xai/grok-4-0709",
  "xai/grok-4",
  "xai/grok-4-fast-reasoning",
  "xai/grok-3",
  "xai/grok-3-mini",
] as const;

export const cloudModelIdPattern =
  /^(openai|google|anthropic|perplexity|moonshotai|xai)\/[A-Za-z0-9._:/-]+$/;

export const ollamaModelIdSchema = z
  .string()
  .regex(/^ollama\/[A-Za-z0-9._:/-]+$/, "Invalid Ollama model id");

export const cloudModelIdSchema = z
  .string()
  .regex(cloudModelIdPattern, "Invalid cloud model id");
export const modelIdSchema = z.union([cloudModelIdSchema, ollamaModelIdSchema]);

export type OllamaModelId = `ollama/${string}`;
export type CloudModelId =
  | (typeof cloudModelIds)[number]
  | `${Exclude<ModelProvider, "ollama">}/${string}`;
export type ModelId = CloudModelId | OllamaModelId;

export type ModelProvider =
  | "ollama"
  | "openai"
  | "google"
  | "anthropic"
  | "perplexity"
  | "moonshotai"
  | "xai";

export type ModelOption = {
  id: ModelId;
  label: string;
  description: string;
  provider: ModelProvider;
  requiresApiKeyEnv?: string;
};

export const defaultModelId: ModelId = "ollama/qwen2.5:latest";

export const models: ModelOption[] = [
  {
    id: "openai/gpt-5.5",
    label: "GPT-5.5",
    description: "OpenAI general purpose reasoning",
    provider: "openai",
    requiresApiKeyEnv: "OPENAI_API_KEY",
  },
  {
    id: "openai/gpt-5.4",
    label: "GPT-5.4",
    description: "OpenAI general purpose chat",
    provider: "openai",
    requiresApiKeyEnv: "OPENAI_API_KEY",
  },
  {
    id: "openai/gpt-5.4-mini",
    label: "GPT-5.4 Mini",
    description: "OpenAI smaller fast model",
    provider: "openai",
    requiresApiKeyEnv: "OPENAI_API_KEY",
  },
  {
    id: "google/gemini-3.1-pro",
    label: "Gemini 3.1 Pro",
    description: "Google flagship model",
    provider: "google",
    requiresApiKeyEnv: "GOOGLE_GENERATIVE_AI_API_KEY",
  },
  {
    id: "google/gemini-3-flash",
    label: "Gemini 3 Flash",
    description: "Fast Google model",
    provider: "google",
    requiresApiKeyEnv: "GOOGLE_GENERATIVE_AI_API_KEY",
  },
  {
    id: "google/gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash Lite",
    description: "Lightweight Google model",
    provider: "google",
    requiresApiKeyEnv: "GOOGLE_GENERATIVE_AI_API_KEY",
  },
  {
    id: "anthropic/claude-opus-4-7",
    label: "Claude Opus 4.7",
    description: "Anthropic high-capability model",
    provider: "anthropic",
    requiresApiKeyEnv: "ANTHROPIC_API_KEY",
  },
  {
    id: "anthropic/claude-sonnet-4-6",
    label: "Claude Sonnet 4.6",
    description: "Anthropic balanced reasoning and writing model",
    provider: "anthropic",
    requiresApiKeyEnv: "ANTHROPIC_API_KEY",
  },
  {
    id: "anthropic/claude-haiku-4-5",
    label: "Claude Haiku 4.5",
    description: "Fast Anthropic model",
    provider: "anthropic",
    requiresApiKeyEnv: "ANTHROPIC_API_KEY",
  },
  {
    id: "perplexity/sonar-deep-research",
    label: "Sonar Deep Research",
    description: "Perplexity deep research model",
    provider: "perplexity",
    requiresApiKeyEnv: "PERPLEXITY_API_KEY",
  },
  {
    id: "perplexity/sonar-reasoning-pro",
    label: "Sonar Reasoning Pro",
    description: "Perplexity reasoning model",
    provider: "perplexity",
    requiresApiKeyEnv: "PERPLEXITY_API_KEY",
  },
  {
    id: "perplexity/sonar-reasoning",
    label: "Sonar Reasoning",
    description: "Perplexity reasoning model",
    provider: "perplexity",
    requiresApiKeyEnv: "PERPLEXITY_API_KEY",
  },
  {
    id: "perplexity/sonar-pro",
    label: "Sonar Pro",
    description: "Perplexity web-grounded model",
    provider: "perplexity",
    requiresApiKeyEnv: "PERPLEXITY_API_KEY",
  },
  {
    id: "perplexity/sonar",
    label: "Sonar",
    description: "Perplexity fast web-grounded model",
    provider: "perplexity",
    requiresApiKeyEnv: "PERPLEXITY_API_KEY",
  },
  {
    id: "moonshotai/kimi-k2.6",
    label: "Kimi K2.6",
    description: "Moonshot AI Kimi model",
    provider: "moonshotai",
    requiresApiKeyEnv: "MOONSHOT_API_KEY",
  },
  {
    id: "moonshotai/kimi-k2.5",
    label: "Kimi K2.5",
    description: "Moonshot AI Kimi general model",
    provider: "moonshotai",
    requiresApiKeyEnv: "MOONSHOT_API_KEY",
  },
  {
    id: "moonshotai/kimi-k2",
    label: "Kimi K2",
    description: "Moonshot AI Kimi model",
    provider: "moonshotai",
    requiresApiKeyEnv: "MOONSHOT_API_KEY",
  },
  {
    id: "moonshotai/kimi-k2-thinking",
    label: "Kimi K2 Thinking",
    description: "Moonshot AI Kimi reasoning model",
    provider: "moonshotai",
    requiresApiKeyEnv: "MOONSHOT_API_KEY",
  },
  {
    id: "xai/grok-4-0709",
    label: "Grok 4 0709",
    description: "xAI Grok model",
    provider: "xai",
    requiresApiKeyEnv: "XAI_API_KEY",
  },
  {
    id: "xai/grok-4-fast-reasoning",
    label: "Grok 4 Fast Reasoning",
    description: "xAI fast reasoning model",
    provider: "xai",
    requiresApiKeyEnv: "XAI_API_KEY",
  },
  {
    id: "xai/grok-3",
    label: "Grok 3",
    description: "xAI Grok model",
    provider: "xai",
    requiresApiKeyEnv: "XAI_API_KEY",
  },
  {
    id: "xai/grok-3-mini",
    label: "Grok 3 Mini",
    description: "xAI smaller Grok model",
    provider: "xai",
    requiresApiKeyEnv: "XAI_API_KEY",
  },
];

export function isModelId(value: unknown): value is ModelId {
  return modelIdSchema.safeParse(value).success;
}

export function isCloudModelId(value: ModelId): value is CloudModelId {
  return cloudModelIdSchema.safeParse(value).success;
}

export function isOllamaModelId(value: ModelId): value is OllamaModelId {
  return value.startsWith("ollama/");
}

export function getModelProvider(modelId: ModelId): ModelProvider {
  if (isOllamaModelId(modelId)) {
    return "ollama";
  }

  return modelId.split("/", 1)[0] as ModelProvider;
}

export function toNativeModelName(modelId: ModelId) {
  return modelId.replace(/^[^/]+\//, "");
}
