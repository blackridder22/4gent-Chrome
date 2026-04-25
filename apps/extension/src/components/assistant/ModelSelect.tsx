import { useEffect, useMemo, useState } from "react";
import {
  isModelId,
  models,
  type ModelId,
  type ModelOption,
  type ModelProvider,
} from "@4gent/shared";
import { modelsEndpoint } from "@/lib/api";

type BackendModelOption = ModelOption & {
  configured?: boolean;
  installed?: boolean;
};

type ModelsResponse = {
  defaultModelId?: string;
  models?: Array<BackendModelOption & { id: string }>;
};

const providerLabels: Record<ModelProvider, string> = {
  ollama: "Ollama",
  openai: "OpenAI",
  google: "Google",
  anthropic: "Anthropic",
  perplexity: "Perplexity",
  moonshotai: "MoonshotAI",
  xai: "xAI Grok",
};

const providerOrder: ModelProvider[] = [
  "ollama",
  "openai",
  "google",
  "anthropic",
  "perplexity",
  "moonshotai",
  "xai",
];

const providerLogo: Record<ModelProvider, string> = {
  ollama: "/Logo/provider-logo/ollama.svg",
  openai: "/Logo/provider-logo/openai.svg",
  google: "/Logo/provider-logo/google.svg",
  anthropic: "/Logo/provider-logo/anthropic.svg",
  perplexity: "/Logo/provider-logo/perplexity.svg",
  moonshotai: "/Logo/provider-logo/moonshot.svg",
  xai: "/Logo/provider-logo/xai.svg",
};

export function ModelSelect({
  value,
  onValueChange,
  apiUrl,
}: {
  value: ModelId;
  onValueChange: (value: ModelId) => void;
  apiUrl: string;
}) {
  const [runtimeModels, setRuntimeModels] = useState<BackendModelOption[]>(models);
  const [modelsStatus, setModelsStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    const controller = new AbortController();

    setModelsStatus("loading");
    fetch(`${modelsEndpoint(apiUrl)}?t=${Date.now()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Unable to load backend models.");
        }

        return (await response.json()) as ModelsResponse;
      })
      .then((body) => {
        const backendModels = (body.models ?? []).filter((model) =>
          isModelId(model.id),
        ) as BackendModelOption[];

        setRuntimeModels(backendModels.length ? backendModels : models);
        setModelsStatus("ready");
      })
      .catch((error: unknown) => {
        if ((error as Error).name === "AbortError") {
          return;
        }

        setRuntimeModels(models);
        setModelsStatus("error");
      });

    return () => controller.abort();
  }, [apiUrl]);

  const enabledModels = useMemo(
    () => runtimeModels.filter((model) => isModelEnabled(model)),
    [runtimeModels],
  );
  const selectedModel = runtimeModels.find((model) => model.id === value);
  const displayModel = selectedModel ?? enabledModels[0];
  const selectValue = selectedModel?.id ?? enabledModels[0]?.id ?? "";

  useEffect(() => {
    if (modelsStatus !== "ready" || runtimeModels.length === 0) {
      return;
    }

    if ((!selectedModel || !isModelEnabled(selectedModel)) && enabledModels[0]) {
      onValueChange(enabledModels[0].id);
    }
  }, [enabledModels, modelsStatus, onValueChange, runtimeModels.length, selectedModel]);

  return (
    <label
      className="model-select-trigger flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-input bg-background px-2 text-xs outline-none focus-within:ring-2 focus-within:ring-ring/50"
      title={displayModel?.label ?? "Select a model"}
    >
      {displayModel ? (
        <img
          src={providerLogo[displayModel.provider]}
          alt=""
          className="size-3.5 shrink-0"
        />
      ) : null}
      <select
        value={selectValue}
        onChange={(event) => onValueChange(event.target.value as ModelId)}
        className="min-w-0 flex-1 appearance-none bg-transparent text-xs outline-none"
        aria-label="Select model"
      >
        {modelsStatus === "loading" && enabledModels.length === 0 ? (
          <option value="">Loading models</option>
        ) : null}
        {providerOrder.map((provider) => {
          const providerModels = runtimeModels.filter(
            (model) => model.provider === provider,
          );

          if (providerModels.length === 0) {
            return null;
          }

          return (
            <optgroup key={provider} label={providerLabels[provider]}>
              {providerModels.map((model) => {
                const disabledReason = getDisabledReason(model);

                return (
                  <option
                    key={model.id}
                    value={model.id}
                    disabled={Boolean(disabledReason)}
                  >
                    {disabledReason ? `${model.label} - ${disabledReason}` : model.label}
                  </option>
                );
              })}
            </optgroup>
          );
        })}
      </select>
      <span className="pointer-events-none shrink-0 text-muted-foreground">⌄</span>
      {modelsStatus === "error" ? (
        <span className="sr-only">Using bundled model list.</span>
      ) : null}
    </label>
  );
}

function isModelEnabled(model: BackendModelOption) {
  return model.configured !== false && model.installed !== false;
}

function getDisabledReason(model: BackendModelOption) {
  if (model.configured === false) {
    return `Missing ${model.requiresApiKeyEnv ?? "API key"}`;
  }

  if (model.installed === false) {
    return "Not installed locally";
  }

  return undefined;
}
