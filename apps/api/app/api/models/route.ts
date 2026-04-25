import {
  defaultModelId,
  isOllamaModelId,
  models,
  type ModelOption,
  type OllamaModelId,
} from "@4gent/shared";
import { corsHeaders, optionsResponse } from "@/http/cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OllamaTag = {
  name?: string;
  model?: string;
};

type OllamaTagsResponse = {
  models?: OllamaTag[];
};

function isConfigured(requiresApiKeyEnv?: string) {
  return requiresApiKeyEnv ? Boolean(process.env[requiresApiKeyEnv]) : true;
}

function envOrDefault(value: string | undefined, fallback: string) {
  return value?.trim() || fallback;
}

function toOllamaModelOption(modelName: string): ModelOption {
  return {
    id: `ollama/${modelName}` as OllamaModelId,
    label: modelName,
    description: "Installed local Ollama model",
    provider: "ollama",
  };
}

async function getInstalledOllamaModels() {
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
      return [];
    }

    const body = (await response.json()) as OllamaTagsResponse;

    return Array.from(
      new Set(
        (body.models ?? [])
          .map((model) => model.model ?? model.name)
          .filter((model): model is string => Boolean(model))
          .sort((a, b) => a.localeCompare(b)),
      ),
    );
  } catch {
    return [];
  }
}

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export async function GET(request: Request) {
  const installedOllamaModels = await getInstalledOllamaModels();
  const ollamaOptions = installedOllamaModels.map(toOllamaModelOption);
  const cloudOptions = models.filter((model) => !isOllamaModelId(model.id));
  const modelOptions = [...ollamaOptions, ...cloudOptions];

  return Response.json(
    {
      defaultModelId: envOrDefault(process.env.DEFAULT_MODEL_ID, defaultModelId),
      installedOllamaModels,
      models: modelOptions.map((model) => ({
        ...model,
        configured: isConfigured(model.requiresApiKeyEnv),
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
