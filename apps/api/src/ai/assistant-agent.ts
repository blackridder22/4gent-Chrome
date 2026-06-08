import { stepCountIs, ToolLoopAgent, type ToolLoopAgentSettings } from "ai";
import {
  defaultActiveTools,
  defaultToolPolicy,
  getModelProvider,
  type AgentToolName,
  type BrowserContextPayload,
  type CurrentDateTime,
  type MemoryCredential,
  type PersonalizationMemory,
  type ProviderCredential,
  type QuickActionId,
  type ReasoningEffort,
  type ToolPolicy,
} from "@agent-chrome/shared";
import { buildSystemPrompt } from "./system-prompt";
import { resolveChatModel, resolveModelId } from "./models";
import { createAgentTools } from "./tools";

export function createAssistantAgent({
  modelId,
  credential,
  imageCredential,
  currentDateTime,
  context,
  memory,
  memoryCredential,
  quickActionId,
  toolPolicy = defaultToolPolicy,
  activeTools = defaultActiveTools,
  reasoningEffort,
  chromeToolsRequested,
  chromeToolsAvailable,
  chromeToolWorkflowPreferred,
}: {
  modelId?: unknown;
  credential?: ProviderCredential;
  imageCredential?: ProviderCredential;
  currentDateTime?: CurrentDateTime;
  context?: BrowserContextPayload;
  memory?: PersonalizationMemory;
  memoryCredential?: MemoryCredential;
  quickActionId?: QuickActionId;
  toolPolicy?: ToolPolicy;
  activeTools?: AgentToolName[];
  reasoningEffort?: ReasoningEffort;
  chromeToolsRequested?: boolean;
  chromeToolsAvailable?: boolean;
  chromeToolWorkflowPreferred?: boolean;
}): ToolLoopAgent<any, any, any> {
  const requestedModelId = resolveModelId(modelId);
  const provider = getModelProvider(requestedModelId);
  const effectiveImageCredential =
    imageCredential ?? (isImageProviderCredential(credential) ? credential : undefined);
  const tools = createAgentTools({
    context,
    imageCredential: effectiveImageCredential,
    memory,
    memoryCredential,
    toolPolicy,
  });
  const effectiveActiveTools = activeTools.filter((toolName) =>
    Object.hasOwn(tools, toolName),
  );
  const toolsEnabled = effectiveActiveTools.length > 0;
  const effectiveChromeToolsAvailable = chromeToolsAvailable;
  const effectiveReasoningEffort = getEffectiveReasoningEffort({
    modelId: requestedModelId,
    reasoningEffort,
  });
  const resolved = resolveChatModel(requestedModelId, {
    credential,
    reasoningEffort: effectiveReasoningEffort,
  });
  const maxSteps = toolsEnabled
    ? provider === "ollama"
      ? envInt("OLLAMA_MAX_AGENT_STEPS", 3)
      : envInt("CLOUD_MAX_AGENT_STEPS", 6)
    : 1;

  if (!toolsEnabled) {
    return new ToolLoopAgent({
      model: resolved.model,
      instructions: buildSystemPrompt({
        context,
        currentDateTime,
        memory,
        quickActionId,
        toolsEnabled: false,
        chromeToolsRequested,
        chromeToolsAvailable: effectiveChromeToolsAvailable,
        chromeToolWorkflowPreferred,
      }),
      tools: {},
      providerOptions: createProviderOptions(
        resolved.modelId,
        effectiveReasoningEffort,
      ),
      stopWhen: stepCountIs(maxSteps),
    });
  }

  return new ToolLoopAgent({
    model: resolved.model,
    instructions: buildSystemPrompt({
      context,
      currentDateTime,
      memory,
      quickActionId,
      toolsEnabled,
      chromeToolsRequested,
      chromeToolsAvailable: effectiveChromeToolsAvailable,
      chromeToolWorkflowPreferred,
    }),
    tools,
    activeTools: effectiveActiveTools as any,
    providerOptions: createProviderOptions(
      resolved.modelId,
      effectiveReasoningEffort,
    ),
    stopWhen: stepCountIs(maxSteps),
  });
}

function isImageProviderCredential(
  credential?: ProviderCredential,
): credential is ProviderCredential {
  return credential?.provider === "openai" || credential?.provider === "google";
}

function getEffectiveReasoningEffort({
  modelId,
  reasoningEffort,
}: {
  modelId: string;
  reasoningEffort?: ReasoningEffort;
}) {
  if (!reasoningEffort) {
    return undefined;
  }

  return reasoningEffort;
}

function createProviderOptions(
  modelId: string,
  reasoningEffort?: ReasoningEffort,
): ToolLoopAgentSettings["providerOptions"] {
  if (modelId.startsWith("moonshotai/") && !reasoningEffort) {
    return {
      moonshotai: {
        thinking: {
          type: "disabled",
        },
        reasoningHistory: "disabled",
      },
    };
  }

  if (!reasoningEffort) {
    return undefined;
  }

  const provider = modelId.split("/", 1)[0];

  switch (provider) {
    case "openai":
      return {
        openai: {
          reasoningEffort,
          reasoningSummary: "auto",
        },
      };
    case "deepseek":
      return {
        deepseek: {
          thinking: {
            type: "enabled",
          },
          reasoningEffort: toDeepSeekReasoningEffort(reasoningEffort),
        },
      };
    case "mistral":
      return {
        mistral: {
          reasoningEffort: "high",
        },
      };
    case "anthropic":
      return {
        anthropic: {
          effort: reasoningEffort,
          sendReasoning: true,
          thinking: {
            type: "adaptive",
            display: "summarized",
          },
        },
      };
    case "google":
      return {
        google: {
          thinkingConfig: {
            thinkingLevel:
              reasoningEffort === "xhigh" || reasoningEffort === "max"
                ? "high"
                : reasoningEffort,
            includeThoughts: true,
          },
        },
      };
    case "xai":
      return {
        xai: {
          reasoningEffort: reasoningEffort === "high" ? "high" : "low",
        },
      };
    case "moonshotai":
      return {
        moonshotai: {
          thinking: {
            type: "enabled",
          },
          reasoningHistory: "interleaved",
        },
      };
    default:
      return undefined;
  }
}

function toDeepSeekReasoningEffort(reasoningEffort: ReasoningEffort) {
  if (reasoningEffort === "minimal") {
    return "low";
  }

  return reasoningEffort;
}

function envInt(name: string, fallback: number) {
  const rawValue = process.env[name]?.trim();
  const parsed = rawValue ? Number.parseInt(rawValue, 10) : Number.NaN;

  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
