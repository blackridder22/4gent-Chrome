import { corsHeaders, optionsResponse } from "@/http/cors";
import { installConsoleLogCapture } from "@/logging/console-log-store";

export const runtime = "nodejs";

installConsoleLogCapture();

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export function GET(request: Request) {
  return Response.json(
    {
      ok: true,
      service: "agent-chrome-api",
    },
    {
      headers: corsHeaders(request),
    },
  );
}
