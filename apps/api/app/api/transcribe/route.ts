import { transcriptionRequestSchema } from "@agent-chrome/shared";
import { experimental_transcribe as transcribe } from "ai";
import { ModelCredentialError, resolveOpenAITranscriptionModel } from "@/ai/models";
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
  const parsed = transcriptionRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return jsonError(request, 400, "Invalid transcription request.");
  }

  const { audio, credential } = parsed.data;

  try {
    const transcript = await transcribe({
      model: resolveOpenAITranscriptionModel(credential),
      audio: dataUrlOrBase64ToUint8Array(audio),
    });

    const text = transcript.text.trim();

    if (!text) {
      return jsonError(request, 422, "No transcript was generated.");
    }

    return Response.json(
      {
        text,
        language: transcript.language,
        durationInSeconds: transcript.durationInSeconds,
      },
      { headers: corsHeaders(request) },
    );
  } catch (error) {
    if (error instanceof ModelCredentialError) {
      return jsonError(request, 400, error.message);
    }

    console.error("Transcription route failed", error);
    return jsonError(request, 500, "Unable to transcribe audio.");
  }
}

function dataUrlOrBase64ToUint8Array(value: string) {
  const base64 = value.includes(",") ? value.slice(value.indexOf(",") + 1) : value;
  return Uint8Array.from(Buffer.from(base64, "base64"));
}
