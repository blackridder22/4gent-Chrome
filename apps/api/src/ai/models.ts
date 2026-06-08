import { createAnthropic } from "@ai-sdk/anthropic";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createMistral } from "@ai-sdk/mistral";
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
} from "@agent-chrome/shared";

type ImageProvider = "openai" | "google";

const ollama = createOllama({
  baseURL: envOrDefault(process.env.OLLAMA_BASE_URL, "http://127.0.0.1:11434"),
});

function envOrDefault(value: string | undefined, fallback: string) {
  return value?.trim() || fallback;
}

const providerEnvVars: Record<CloudProvider, string> = {
  openai: "OPENAI_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
  mistral: "MISTRAL_API_KEY",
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
    case "deepseek":
      return {
        modelId: resolvedModelId,
        model: createDeepSeek({
          apiKey: resolveProviderApiKey(provider, credential),
        })(nativeModelName),
      };
    case "mistral":
      return {
        modelId: resolvedModelId,
        model: createMistral({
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

export function resolveImageModel(options?: {
  credential?: ProviderCredential;
  modelId?: string;
}) {
  const imageModelId = resolveImageModelId(options);
  const provider = getImageModelProvider(imageModelId);
  const nativeModelName = imageModelId.replace(/^[^/]+\//, "");

  switch (provider) {
    case "openai":
      return {
        provider,
        modelId: imageModelId,
        model: createOpenAI({
          apiKey: resolveProviderApiKey(provider, options?.credential),
        }).image(nativeModelName),
      };
    case "google":
      return {
        provider,
        modelId: imageModelId,
        model: createGoogleGenerativeAI({
          apiKey: resolveProviderApiKey(provider, options?.credential),
        }).image(nativeModelName),
      };
  }
}

function resolveImageModelId(options?: {
  credential?: ProviderCredential;
  modelId?: string;
}) {
  const requestedModelId = normalizeImageModelId(options?.modelId);
  if (requestedModelId) {
    return requestedModelId;
  }

  const configuredModelId = normalizeImageModelId(
    process.env.IMAGE_MODEL_ID ?? process.env.IMAGE_MODEL,
  );
  if (configuredModelId) {
    return configuredModelId;
  }

  if (options?.credential?.provider === "google") {
    return "google/imagen-4.0-generate-001";
  }

  return "openai/gpt-image-1";
}

function normalizeImageModelId(modelId?: string) {
  const trimmed = modelId?.trim();

  if (!trimmed) {
    return undefined;
  }

  if (trimmed.startsWith("openai/") || trimmed.startsWith("google/")) {
    getImageModelProvider(trimmed);
    return trimmed;
  }

  if (trimmed.startsWith("imagen-") || trimmed.startsWith("gemini-")) {
    return `google/${trimmed}`;
  }

  return `openai/${trimmed}`;
}

function getImageModelProvider(modelId: string): ImageProvider {
  const provider = modelId.split("/", 1)[0];

  if (provider === "openai" || provider === "google") {
    return provider;
  }

  throw new ModelCredentialError(
    `Unsupported image model provider "${provider}". Use an OpenAI or Google image model.`,
  );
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
