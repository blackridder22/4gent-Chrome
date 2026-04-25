import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createMoonshotAI } from "@ai-sdk/moonshotai";
import { createOpenAI } from "@ai-sdk/openai";
import { createPerplexity } from "@ai-sdk/perplexity";
import { createXai } from "@ai-sdk/xai";
import { createOllama } from "ai-sdk-ollama";
import {
  defaultModelId,
  getModelProvider,
  isModelId,
  toNativeModelName,
  type CloudProvider,
  type ModelId,
  type ProviderCredential,
  type ReasoningEffort,
} from "@4gent/shared";

const ollama = createOllama({
  baseURL: envOrDefault(process.env.OLLAMA_BASE_URL, "http://127.0.0.1:11434"),
});

function envOrDefault(value: string | undefined, fallback: string) {
  return value?.trim() || fallback;
}

const providerEnvVars: Record<CloudProvider, string> = {
  openai: "OPENAI_API_KEY",
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  perplexity: "PERPLEXITY_API_KEY",
  moonshotai: "MOONSHOT_API_KEY",
  xai: "XAI_API_KEY",
};

export class ModelCredentialError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelCredentialError";
  }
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

export function resolveChatModel(
  modelId?: unknown,
  options?: {
    credential?: ProviderCredential;
    reasoningEffort?: ReasoningEffort;
  },
) {
  const resolvedModelId = resolveModelId(modelId);
  const nativeModelName = toNativeModelName(resolvedModelId);
  const provider = getModelProvider(resolvedModelId);
  const credential = options?.credential;

  switch (provider) {
    case "ollama":
      return {
        modelId: resolvedModelId,
        model: ollama(nativeModelName, {
          keep_alive: envOrDefault(process.env.OLLAMA_KEEP_ALIVE, "2m"),
          think: Boolean(options?.reasoningEffort),
        }),
      };
    case "openai":
      return {
        modelId: resolvedModelId,
        model: createOpenAI({
          apiKey: resolveProviderApiKey(provider, credential),
        })(nativeModelName),
      };
    case "google":
      return {
        modelId: resolvedModelId,
        model: createGoogleGenerativeAI({
          apiKey: resolveProviderApiKey(provider, credential),
        })(nativeModelName),
      };
    case "anthropic":
      return {
        modelId: resolvedModelId,
        model: createAnthropic({
          apiKey: resolveProviderApiKey(provider, credential),
        })(nativeModelName),
      };
    case "perplexity":
      return {
        modelId: resolvedModelId,
        model: createPerplexity({
          apiKey: resolveProviderApiKey(provider, credential),
        })(nativeModelName),
      };
    case "moonshotai":
      return {
        modelId: resolvedModelId,
        model: createMoonshotAI({
          apiKey: resolveProviderApiKey(provider, credential),
        })(nativeModelName),
      };
    case "xai":
      return {
        modelId: resolvedModelId,
        model: createXai({
          apiKey: resolveProviderApiKey(provider, credential),
        })(nativeModelName),
      };
  }
}

export function resolveOpenAITranscriptionModel(credential?: ProviderCredential) {
  const configuredModel = process.env.TRANSCRIPTION_MODEL?.trim();
  const modelId = normalizeOpenAITranscriptionModelId(configuredModel);

  return createOpenAI({
    apiKey: resolveProviderApiKey("openai", credential),
  }).transcription(modelId);
}

function normalizeOpenAITranscriptionModelId(modelId?: string) {
  const resolved = modelId || "openai/gpt-4o-mini-transcribe";
  const nativeModelName = resolved.replace(/^openai\//, "");

  if (
    nativeModelName === "whisper-1" ||
    nativeModelName === "gpt-4o-transcribe" ||
    nativeModelName.startsWith("gpt-4o-mini-transcribe")
  ) {
    return nativeModelName;
  }

  return "gpt-4o-mini-transcribe";
}

function resolveProviderApiKey(
  provider: CloudProvider,
  credential?: ProviderCredential,
) {
  if (credential) {
    if (credential.provider !== provider) {
      throw new ModelCredentialError(
        `Credential provider "${credential.provider}" does not match selected model provider "${provider}".`,
      );
    }

    return credential.apiKey;
  }

  const envVar = providerEnvVars[provider];
  const apiKey = process.env[envVar]?.trim();

  if (!apiKey) {
    throw new ModelCredentialError(
      `Missing API key for ${provider}. Save a local provider key in extension settings or set ${envVar} on the backend.`,
    );
  }

  return apiKey;
}
