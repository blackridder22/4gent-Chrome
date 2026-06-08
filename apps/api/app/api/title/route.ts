import { generateText } from "ai";
import { titleRequestSchema } from "@agent-chrome/shared";
import { ModelCredentialError, resolveChatModel } from "@/ai/models";
import { corsHeaders, optionsResponse } from "@/http/cors";
import { jsonError } from "@/http/errors";
import { installConsoleLogCapture } from "@/logging/console-log-store";

export const runtime = "nodejs";

installConsoleLogCapture();

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export async function POST(request: Request) {
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = titleRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return jsonError(request, 400, "Invalid title request.");
  }

  const { modelId, userText, assistantText, credential } = parsed.data;

  try {
    const resolved = resolveChatModel(modelId, { credential });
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
    if (error instanceof ModelCredentialError) {
      return jsonError(request, 400, error.message);
    }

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
