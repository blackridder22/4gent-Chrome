import { useEffect, useMemo, useState } from "react";
import {
  defaultModelId,
  getReasoningCapability,
  isCloudProvider,
  isModelId,
  isOllamaModelId,
  models,
  type ModelId,
  type ModelOption,
  type ModelProvider,
  type ProviderApiKeys,
} from "@agent-chrome/shared";
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorTrigger,
} from "@/components/ai-elements/model-selector";
import { Badge } from "@/components/ui/badge";
import { modelsEndpoint } from "@/lib/api";
import { getProviderKeys, PROVIDER_KEYS_STORAGE_KEY } from "@/lib/provider-keys";

type BackendModelOption = ModelOption & {
  configured?: boolean;
  installed?: boolean;
};

type ModelsResponse = {
  defaultModelId?: string;
  ollamaReachable?: boolean;
  models?: Array<BackendModelOption & { id: string }>;
};

const providerLabels: Record<ModelProvider, string> = {
  ollama: "Ollama",
  openai: "OpenAI",
  deepseek: "DeepSeek",
  mistral: "Mistral",
  google: "Google",
  anthropic: "Anthropic",
  perplexity: "Perplexity",
  moonshotai: "MoonshotAI",
  xai: "xAI Grok",
};

const providerOrder: ModelProvider[] = [
  "ollama",
  "openai",
  "deepseek",
  "mistral",
  "google",
  "anthropic",
  "perplexity",
  "moonshotai",
  "xai",
];

const providerLogo: Record<ModelProvider, string> = {
  ollama: "/Logo/provider-logo/ollama.svg",
  openai: "/Logo/provider-logo/openai.svg",
  deepseek: "/Logo/provider-logo/deepseek.svg",
  mistral: "/Logo/provider-logo/mistral.svg",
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
  const [open, setOpen] = useState(false);
  const [runtimeModels, setRuntimeModels] = useState<BackendModelOption[]>(models);
  const [localProviderKeys, setLocalProviderKeys] = useState<ProviderApiKeys>({});
  const [modelsStatus, setModelsStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    void getProviderKeys().then(setLocalProviderKeys);

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== "local" || !changes[PROVIDER_KEYS_STORAGE_KEY]) {
        return;
      }

      void getProviderKeys().then(setLocalProviderKeys);
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);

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

        setRuntimeModels(
          backendModels.length
            ? backendModels
            : getBundledModelFallback(body.ollamaReachable),
        );
        setModelsStatus("ready");
      })
      .catch((error: unknown) => {
        if ((error as Error).name === "AbortError") {
          return;
        }

        setRuntimeModels(getBundledModelFallback(false));
        setModelsStatus("error");
      });

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [apiUrl]);

  const enabledModels = useMemo(
    () => runtimeModels.filter((model) => isModelEnabled(model, localProviderKeys)),
    [localProviderKeys, runtimeModels],
  );
  const selectedModel = runtimeModels.find((model) => model.id === value);
  const displayModel = selectedModel ?? enabledModels[0];

  useEffect(() => {
    if (modelsStatus !== "ready" || runtimeModels.length === 0) {
      return;
    }

    if (
      (!selectedModel || !isModelEnabled(selectedModel, localProviderKeys)) &&
      enabledModels[0]
    ) {
      onValueChange(enabledModels[0].id);
    }
  }, [
    enabledModels,
    localProviderKeys,
    modelsStatus,
    onValueChange,
    runtimeModels.length,
    selectedModel,
  ]);

  return (
    <ModelSelector open={open} onOpenChange={setOpen}>
      <ModelSelectorTrigger asChild>
        <button
          type="button"
          className="model-select-trigger control-compact flex h-7 min-w-0 flex-1 items-center gap-1.5 px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          title={displayModel?.label ?? "Select a model"}
          aria-label="Select model"
        >
          {displayModel ? (
            <img
              src={providerLogo[displayModel.provider]}
              alt=""
              className="size-3.5 shrink-0"
            />
          ) : null}
          <span className="min-w-0 flex-1 truncate text-left">
            {displayModel?.label ??
              (modelsStatus === "loading" ? "Loading models" : "Select model")}
          </span>
          <span className="shrink-0 text-muted-foreground">⌄</span>
          {modelsStatus === "error" ? (
            <span className="sr-only">Using bundled model list.</span>
          ) : null}
        </button>
      </ModelSelectorTrigger>
      <ModelSelectorContent className="surface-raised max-w-[calc(100%-1.5rem)] rounded-[var(--surface-radius)] sm:max-w-sm">
        <ModelSelectorInput placeholder="Search models..." />
        <ModelSelectorList>
          <ModelSelectorEmpty>No models found.</ModelSelectorEmpty>
          {providerOrder.map((provider) => {
            const providerModels = runtimeModels.filter(
              (model) => model.provider === provider,
            );

            if (providerModels.length === 0) {
              return null;
            }

            return (
              <ModelSelectorGroup key={provider} heading={providerLabels[provider]}>
                {providerModels.map((model) => {
                  const disabledReason = getDisabledReason(model, localProviderKeys);
                  const reasoningBadge = getReasoningBadge(model);

                  return (
                    <ModelSelectorItem
                      key={model.id}
                      value={`${providerLabels[provider]} ${model.label} ${model.id}`}
                      disabled={Boolean(disabledReason)}
                      onSelect={() => {
                        if (disabledReason) {
                          return;
                        }

                        onValueChange(model.id);
                        setOpen(false);
                      }}
                    >
                      <img
                        src={providerLogo[model.provider]}
                        alt=""
                        className="size-4 shrink-0"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{model.label}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {disabledReason ?? model.description}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-wrap justify-end gap-1">
                        {reasoningBadge ? (
                          <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                            {reasoningBadge}
                          </Badge>
                        ) : null}
                        {model.supportsTools !== false ? (
                          <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                            Tools
                          </Badge>
                        ) : null}
                      </span>
                    </ModelSelectorItem>
                  );
                })}
              </ModelSelectorGroup>
            );
          })}
        </ModelSelectorList>
      </ModelSelectorContent>
    </ModelSelector>
  );
}

function isModelEnabled(model: BackendModelOption, localProviderKeys: ProviderApiKeys) {
  if (model.provider === "ollama") {
    return model.installed !== false;
  }

  if (!isCloudProvider(model.provider)) {
    return model.installed !== false && model.configured !== false;
  }

  return (
    model.installed !== false &&
    (model.configured !== false || Boolean(localProviderKeys[model.provider]))
  );
}

function getDisabledReason(
  model: BackendModelOption,
  localProviderKeys: ProviderApiKeys,
) {
  if (model.provider === "ollama") {
    return model.installed === false
      ? "Ollama not reachable or model not installed"
      : undefined;
  }

  if (!isCloudProvider(model.provider)) {
    if (model.installed === false) {
      return "Provider is not installed locally";
    }

    return undefined;
  }

  if (model.configured === false && !localProviderKeys[model.provider]) {
    return "Missing API key";
  }

  if (model.installed === false) {
    return "Not installed locally";
  }

  return undefined;
}

function getBundledModelFallback(ollamaReachable?: boolean): BackendModelOption[] {
  return [
    {
      id: defaultModelId,
      label: defaultModelId.replace(/^ollama\//, ""),
      description: ollamaReachable
        ? "Ollama model is not installed"
        : "Ollama is not reachable from the backend",
      provider: "ollama",
      installed: false,
      configured: true,
      supportsReasoning: true,
      reasoningControl: "toggle",
      supportsTools: true,
    },
    ...models.filter((model) => !isOllamaModelId(model.id)),
  ];
}

function getReasoningBadge(model: BackendModelOption) {
  const control = model.reasoningControl ?? getReasoningCapability(model.id).kind;

  if (model.supportsReasoning === false || control === "none") {
    return undefined;
  }

  return control === "toggle" ? "Thinking" : "Reasoning";
}
