import { z } from "zod";
import type { ReasoningControlKind } from "./reasoning";

export const cloudModelIds = [
  "openai/gpt-5.5",
  "openai/gpt-5.4",
  "openai/gpt-5.3-codex",
  "deepseek/deepseek-chat",
  "deepseek/deepseek-reasoner",
  "mistral/mistral-large-latest",
  "mistral/mistral-medium-latest",
  "mistral/magistral-medium-latest",
  "google/gemini-3.1-pro-preview",
  "google/gemini-3-flash-preview",
  "google/gemma-4-31b",
  "anthropic/claude-opus-4-7",
  "anthropic/claude-mythos-20260407",
  "anthropic/claude-opus-4-6",
  "perplexity/sonar-reasoning-pro",
  "perplexity/sonar-pro",
  "perplexity/sonar",
  "moonshotai/kimi-k2.6",
  "moonshotai/kimi-v1.5",
  "xai/grok-4.3-beta",
  "xai/grok-4.2",
  "xai/grok-4",
] as const;

export const cloudModelIdPattern =
  /^(openai|deepseek|mistral|google|anthropic|perplexity|moonshotai|xai)\/[A-Za-z0-9._:/-]+$/;

export const cloudProviders = [
  "openai",
  "deepseek",
  "mistral",
  "google",
  "anthropic",
  "perplexity",
  "moonshotai",
  "xai",
] as const;

export const cloudProviderSchema = z.enum(cloudProviders);

export const ollamaModelIdSchema = z
  .string()
  .regex(/^ollama\/[A-Za-z0-9._:/-]+$/, "Invalid Ollama model id");

export const cloudModelIdSchema = z
  .string()
  .regex(cloudModelIdPattern, "Invalid cloud model id");
export const modelIdSchema = z.union([cloudModelIdSchema, ollamaModelIdSchema]);

export type OllamaModelId = `ollama/${string}`;
export type CloudProvider = (typeof cloudProviders)[number];
export type CloudModelId =
  | (typeof cloudModelIds)[number]
  | `${Exclude<ModelProvider, "ollama">}/${string}`;
export type ModelId = CloudModelId | OllamaModelId;

export type LocalProvider = "ollama";
export type ModelProvider = LocalProvider | CloudProvider;

export type ModelOption = {
  id: ModelId;
  label: string;
  description: string;
  provider: ModelProvider;
  requiresApiKeyEnv?: string;
  supportsReasoning?: boolean;
  reasoningControl?: ReasoningControlKind;
  supportsTools?: boolean;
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
    id: "openai/gpt-5.3-codex",
    label: "GPT-5.3-Codex",
    description: "OpenAI coding-optimized model",
    provider: "openai",
    requiresApiKeyEnv: "OPENAI_API_KEY",
  },
  {
    id: "deepseek/deepseek-chat",
    label: "DeepSeek Chat",
    description: "DeepSeek general chat model",
    provider: "deepseek",
    requiresApiKeyEnv: "DEEPSEEK_API_KEY",
  },
  {
    id: "deepseek/deepseek-reasoner",
    label: "DeepSeek Reasoner",
    description: "DeepSeek reasoning model",
    provider: "deepseek",
    requiresApiKeyEnv: "DEEPSEEK_API_KEY",
  },
  {
    id: "mistral/mistral-large-latest",
    label: "Mistral Large",
    description: "Mistral flagship chat model",
    provider: "mistral",
    requiresApiKeyEnv: "MISTRAL_API_KEY",
  },
  {
    id: "mistral/mistral-medium-latest",
    label: "Mistral Medium",
    description: "Mistral balanced chat model",
    provider: "mistral",
    requiresApiKeyEnv: "MISTRAL_API_KEY",
  },
  {
    id: "mistral/magistral-medium-latest",
    label: "Magistral Medium",
    description: "Mistral reasoning model",
    provider: "mistral",
    requiresApiKeyEnv: "MISTRAL_API_KEY",
  },
  {
    id: "google/gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro Preview",
    description: "Google flagship Gemini preview model",
    provider: "google",
    requiresApiKeyEnv: "GOOGLE_GENERATIVE_AI_API_KEY",
  },
  {
    id: "google/gemini-3-flash-preview",
    label: "Gemini 3 Flash Preview",
    description: "Fast Google Gemini preview model",
    provider: "google",
    requiresApiKeyEnv: "GOOGLE_GENERATIVE_AI_API_KEY",
  },
  {
    id: "google/gemma-4-31b",
    label: "Gemma 4 (31B)",
    description: "Google Gemma open model",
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
    id: "anthropic/claude-mythos-20260407",
    label: "Claude Mythos Preview",
    description: "Anthropic Claude preview model",
    provider: "anthropic",
    requiresApiKeyEnv: "ANTHROPIC_API_KEY",
  },
  {
    id: "anthropic/claude-opus-4-6",
    label: "Claude Opus 4.6",
    description: "Anthropic Claude Opus model",
    provider: "anthropic",
    requiresApiKeyEnv: "ANTHROPIC_API_KEY",
  },
  {
    id: "perplexity/sonar-pro",
    label: "Sonar Pro",
    description: "Perplexity web-grounded model",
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
    id: "moonshotai/kimi-v1.5",
    label: "Kimi 1.5",
    description: "Moonshot AI Kimi model",
    provider: "moonshotai",
    requiresApiKeyEnv: "MOONSHOT_API_KEY",
  },
  {
    id: "xai/grok-4.3-beta",
    label: "Grok 4.3 Beta",
    description: "xAI Grok beta model",
    provider: "xai",
    requiresApiKeyEnv: "XAI_API_KEY",
  },
  {
    id: "xai/grok-4.2",
    label: "Grok 4.2",
    description: "xAI Grok model",
    provider: "xai",
    requiresApiKeyEnv: "XAI_API_KEY",
  },
  {
    id: "xai/grok-4",
    label: "Grok 4",
    description: "xAI Grok model",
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

export function isCloudProvider(value: unknown): value is CloudProvider {
  return cloudProviderSchema.safeParse(value).success;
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
