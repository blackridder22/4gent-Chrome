import { stepCountIs, ToolLoopAgent, type ToolLoopAgentSettings } from "ai";
import {
  defaultActiveTools,
  defaultToolPolicy,
  getModelProvider,
  type AgentToolName,
  type BrowserContextPayload,
  type PersonalizationMemory,
  type ProviderCredential,
  type QuickActionId,
  type ReasoningEffort,
  type ToolPolicy,
} from "@4gent/shared";
import { buildSystemPrompt } from "./system-prompt";
import { resolveChatModel } from "./models";
import { createAgentTools } from "./tools";

export function createAssistantAgent({
  modelId,
  credential,
  context,
  memory,
  quickActionId,
  toolPolicy = defaultToolPolicy,
  activeTools = defaultActiveTools,
  reasoningEffort,
}: {
  modelId?: unknown;
  credential?: ProviderCredential;
  context?: BrowserContextPayload;
  memory?: PersonalizationMemory;
  quickActionId?: QuickActionId;
  toolPolicy?: ToolPolicy;
  activeTools?: AgentToolName[];
  reasoningEffort?: ReasoningEffort;
}): ToolLoopAgent<never, any, never> {
  const resolved = resolveChatModel(modelId, { credential, reasoningEffort });
  const toolsEnabled = activeTools.length > 0;
  const provider = getModelProvider(resolved.modelId);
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
        memory,
        quickActionId,
        toolsEnabled: false,
      }),
      tools: {},
      providerOptions: createReasoningProviderOptions(
        resolved.modelId,
        reasoningEffort,
      ),
      stopWhen: stepCountIs(maxSteps),
    });
  }

  const tools = createAgentTools({ context, memory, toolPolicy });

  return new ToolLoopAgent({
    model: resolved.model,
    instructions: buildSystemPrompt({
      context,
      memory,
      quickActionId,
      toolsEnabled,
    }),
    tools,
    activeTools,
    providerOptions: createReasoningProviderOptions(
      resolved.modelId,
      reasoningEffort,
    ),
    stopWhen: stepCountIs(maxSteps),
  });
}

function createReasoningProviderOptions(
  modelId: string,
  reasoningEffort?: ReasoningEffort,
): ToolLoopAgentSettings["providerOptions"] {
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

function envInt(name: string, fallback: number) {
  const rawValue = process.env[name]?.trim();
  const parsed = rawValue ? Number.parseInt(rawValue, 10) : Number.NaN;

  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
