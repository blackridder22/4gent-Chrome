import { chatRequestSchema } from "@agent-chrome/shared";
import {
  createAgentUIStreamResponse,
  isReasoningUIPart,
  isToolUIPart,
  type UIMessage,
} from "ai";
import { createAssistantAgent } from "@/ai/assistant-agent";
import { ModelCredentialError } from "@/ai/models";
import { sanitizeMessagesForAgentRequest } from "@/ai/ui-message-sanitizer";
import { corsHeaders, optionsResponse } from "@/http/cors";
import { jsonError } from "@/http/errors";
import { installConsoleLogCapture } from "@/logging/console-log-store";

export const runtime = "nodejs";
export const maxDuration = 60;

installConsoleLogCapture();

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export async function POST(request: Request) {
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return jsonError(request, 400, "Invalid chat request.");
  }

  const {
    messages,
    modelId,
    currentDateTime,
    context,
    quickActionId,
    credential,
    imageCredential,
    memory,
    memoryCredential,
    toolPolicy,
    activeTools,
    reasoningEffort,
    chromeToolsRequested,
    chromeToolsAvailable,
    chromeToolWorkflowPreferred,
  } = parsed.data;

  try {
    const uiMessages = sanitizeMessagesForAgentRequest(messages);
    const effectiveReasoningEffort = shouldDisableMoonshotThinkingForToolTurn({
      modelId,
      reasoningEffort,
      messages: uiMessages,
    })
      ? undefined
      : reasoningEffort;

    const agent = createAssistantAgent({
      modelId,
      credential,
      imageCredential,
      currentDateTime,
      context,
      memory,
      memoryCredential,
      quickActionId,
      toolPolicy,
      activeTools,
      reasoningEffort: effectiveReasoningEffort,
      chromeToolsRequested,
      chromeToolsAvailable,
      chromeToolWorkflowPreferred,
    });

    return createAgentUIStreamResponse({
      agent,
      uiMessages,
      headers: corsHeaders(request),
      sendReasoning: true,
    });
  } catch (error) {
    if (error instanceof ModelCredentialError) {
      return jsonError(request, 400, error.message);
    }

    console.error("Chat route failed", error);
    return jsonError(request, 500, "Unable to start chat stream.");
  }
}

function shouldDisableMoonshotThinkingForToolTurn({
  modelId,
  reasoningEffort,
  messages,
}: {
  modelId?: unknown;
  reasoningEffort?: unknown;
  messages: UIMessage[];
}) {
  if (
    !reasoningEffort ||
    typeof modelId !== "string" ||
    !modelId.startsWith("moonshotai/")
  ) {
    return false;
  }

  const hasAssistantToolTurnWithoutReasoning = messages.some((message) => {
    if (message.role !== "assistant") {
      return false;
    }

    const hasToolCall = message.parts.some(isToolUIPart);
    const hasReasoning = message.parts.some(
      (part) => isReasoningUIPart(part) && part.text.trim().length > 0,
    );

    return hasToolCall && !hasReasoning;
  });

  if (hasAssistantToolTurnWithoutReasoning) {
    console.warn(
      "Moonshot thinking disabled for tool continuation without reasoning content.",
    );
  }

  return hasAssistantToolTurnWithoutReasoning;
}
