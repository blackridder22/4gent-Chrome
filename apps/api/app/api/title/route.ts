import { z } from "zod";
import { generateText } from "ai";
import { modelIdSchema } from "@4gent/shared";
import { resolveChatModel } from "@/ai/models";
import { corsHeaders, optionsResponse } from "@/http/cors";
import { jsonError } from "@/http/errors";

export const runtime = "nodejs";

const titleRequestSchema = z.object({
  modelId: modelIdSchema.optional(),
  userText: z.string().min(1).max(1200),
  assistantText: z.string().max(1600).optional(),
});

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export async function POST(request: Request) {
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = titleRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return jsonError(request, 400, "Invalid title request.");
  }

  const { modelId, userText, assistantText } = parsed.data;
  const resolved = resolveChatModel(modelId);

  try {
    const result = await generateText({
      model: resolved.model,
      system:
        "Create a concise conversation title. Return only the title. Use 3 to 4 words. No punctuation unless necessary.",
      prompt: [
        "User message:",
        userText,
        assistantText ? "\nAssistant response:" : undefined,
        assistantText,
      ]
        .filter(Boolean)
        .join("\n"),
    });

    return Response.json(
      { title: normalizeTitle(result.text) },
      { headers: corsHeaders(request) },
    );
  } catch (error) {
    console.error("Title route failed", error);
    return jsonError(request, 500, "Unable to generate conversation title.");
  }
}

function normalizeTitle(text: string) {
  return (
    text
      .replace(/^["'\s]+|["'\s.]+$/g, "")
      .replace(/\s+/g, " ")
      .split(" ")
      .slice(0, 4)
      .join(" ") || "New conversation"
  );
}
