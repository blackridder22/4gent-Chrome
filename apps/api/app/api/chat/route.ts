import { chatRequestSchema } from "@4gent/shared";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { buildSystemPrompt } from "@/ai/system-prompt";
import { resolveModelId } from "@/ai/gateway";
import { corsHeaders, optionsResponse } from "@/http/cors";
import { jsonError } from "@/http/errors";

export const runtime = "nodejs";

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export async function POST(request: Request) {
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return jsonError(request, 400, "Invalid chat request.");
  }

  const { messages, modelId, context, quickActionId } = parsed.data;
  const resolvedModelId = resolveModelId(modelId);

  try {
    const result = streamText({
      model: resolvedModelId,
      system: buildSystemPrompt({ context, quickActionId }),
      messages: await convertToModelMessages(
        messages as Array<Omit<UIMessage, "id">>,
      ),
    });

    return result.toUIMessageStreamResponse({
      headers: corsHeaders(request),
    });
  } catch (error) {
    console.error("Chat route failed", error);
    return jsonError(request, 500, "Unable to start chat stream.");
  }
}
