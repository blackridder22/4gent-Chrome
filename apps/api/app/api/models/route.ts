import {
  defaultModelId,
  getReasoningCapability,
  isOllamaReasoningModelName,
  isOllamaModelId,
  models,
  type ModelOption,
  type OllamaModelId,
} from "@agent-chrome/shared";
import { corsHeaders, optionsResponse } from "@/http/cors";
import { installConsoleLogCapture } from "@/logging/console-log-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

installConsoleLogCapture();

type OllamaTag = {
  name?: string;
  model?: string;
};

type OllamaTagsResponse = {
  models?: OllamaTag[];
};

type OllamaDiscoveryResult = {
  models: string[];
  reachable: boolean;
};

function isConfigured(requiresApiKeyEnv?: string) {
  return requiresApiKeyEnv ? Boolean(process.env[requiresApiKeyEnv]) : true;
}

function isModelConfigured(model: ModelOption) {
  return isConfigured(model.requiresApiKeyEnv);
}

function envOrDefault(value: string | undefined, fallback: string) {
  return value?.trim() || fallback;
}

function toOllamaModelOption(modelName: string): ModelOption {
  const looksReasoningCapable = isOllamaReasoningModelName(modelName);

  return {
    id: `ollama/${modelName}` as OllamaModelId,
    label: modelName,
    description: looksReasoningCapable
      ? "Installed local Ollama thinking model"
      : "Installed local Ollama model",
    provider: "ollama",
    supportsReasoning: true,
    reasoningControl: "toggle",
  };
}

function withCapabilityMetadata(model: ModelOption): ModelOption {
  const capability = getReasoningCapability(model.id);

  return {
    ...model,
    supportsReasoning: capability.kind !== "none",
    reasoningControl: capability.kind,
    supportsTools: model.supportsTools !== false,
  };
}

async function getInstalledOllamaModels(): Promise<OllamaDiscoveryResult> {
  const baseURL = envOrDefault(
    process.env.OLLAMA_BASE_URL,
    "http://127.0.0.1:11434",
  );

  try {
    const response = await fetch(`${baseURL.replace(/\/$/, "")}/api/tags`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return { models: [], reachable: false };
    }

    const body = (await response.json()) as OllamaTagsResponse;

    return {
      models: Array.from(
        new Set(
          (body.models ?? [])
            .map((model) => model.model ?? model.name)
            .filter((model): model is string => Boolean(model))
            .sort((a, b) => a.localeCompare(b)),
        ),
      ),
      reachable: true,
    };
  } catch {
    return { models: [], reachable: false };
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export async function GET(request: Request) {
  const ollamaDiscovery = await getInstalledOllamaModels();
  const installedOllamaModels = ollamaDiscovery.models;
  const configuredDefaultModelId = envOrDefault(
    process.env.DEFAULT_MODEL_ID,
    defaultModelId,
  );
  const ollamaOptions = installedOllamaModels
    .map(toOllamaModelOption)
    .map(withCapabilityMetadata);
  const fallbackOllamaOptions =
    ollamaOptions.length === 0 && isOllamaModelId(configuredDefaultModelId as any)
      ? [
          withCapabilityMetadata({
            id: configuredDefaultModelId as OllamaModelId,
            label: configuredDefaultModelId.replace(/^ollama\//, ""),
            description: ollamaDiscovery.reachable
              ? "Ollama model is not installed"
              : "Ollama is not reachable from the backend",
            provider: "ollama",
            supportsReasoning: true,
            reasoningControl: "toggle",
          }),
        ]
      : [];
  const cloudOptions = models
    .filter((model) => !isOllamaModelId(model.id))
    .map(withCapabilityMetadata);
  const modelOptions = [...ollamaOptions, ...fallbackOllamaOptions, ...cloudOptions];

  return Response.json(
    {
      defaultModelId: configuredDefaultModelId,
      installedOllamaModels,
      ollamaReachable: ollamaDiscovery.reachable,
      models: modelOptions.map((model) => ({
        ...model,
        configured: isModelConfigured(model),
        installed:
          !isOllamaModelId(model.id) ||
          installedOllamaModels.includes(model.id.replace(/^ollama\//, "")),
      })),
    },
    {
      headers: {
        ...corsHeaders(request),
        "Cache-Control": "no-store",
      },
    },
  );
}
