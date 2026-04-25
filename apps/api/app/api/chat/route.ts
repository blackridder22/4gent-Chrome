import { chatRequestSchema } from "@4gent/shared";
import { createAgentUIStreamResponse } from "ai";
import { createAssistantAgent } from "@/ai/assistant-agent";
import { ModelCredentialError } from "@/ai/models";
import { corsHeaders, optionsResponse } from "@/http/cors";
import { jsonError } from "@/http/errors";

export const runtime = "nodejs";
export const maxDuration = 60;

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
    context,
    quickActionId,
    credential,
    memory,
    toolPolicy,
    activeTools,
    reasoningEffort,
  } = parsed.data;

  try {
    const agent = createAssistantAgent({
      modelId,
      credential,
      context,
      memory,
      quickActionId,
      toolPolicy,
      activeTools,
      reasoningEffort,
    });

    return createAgentUIStreamResponse({
      agent,
      uiMessages: messages,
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
