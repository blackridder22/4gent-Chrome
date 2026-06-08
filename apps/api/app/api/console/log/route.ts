import {
  clearConsoleLogs,
  getConsoleLogs,
  installConsoleLogCapture,
  recordConsoleLog,
} from "@/logging/console-log-store";
import { corsHeaders, optionsResponse } from "@/http/cors";

export const runtime = "nodejs";

installConsoleLogCapture();

export function OPTIONS(request: Request) {
  return optionsResponse(request);
}

export function GET(request: Request) {
  const url = new URL(request.url);
  const level = parseLevel(url.searchParams.get("level"));
  const limit = parseLimit(url.searchParams.get("limit"));
  const logs = getConsoleLogs({ level, limit });

  return Response.json(
    {
      generatedAt: new Date().toISOString(),
      total: logs.length,
      maxEntries: 500,
      logs,
    },
    {
      headers: corsHeaders(request),
    },
  );
}

export function DELETE(request: Request) {
  clearConsoleLogs();

  return Response.json(
    {
      ok: true,
      message: "Console logs cleared.",
    },
    {
      headers: corsHeaders(request),
    },
  );
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    level?: unknown;
    message?: unknown;
    data?: unknown;
    source?: unknown;
  } | null;
  const level = parseLevel(typeof body?.level === "string" ? body.level : null) ?? "info";
  const message = typeof body?.message === "string" ? body.message : "Client log";

  recordConsoleLog(
    level,
    [message, body?.data ?? null],
    body?.source === "extension" ? "extension" : "backend",
  );

  return Response.json(
    {
      ok: true,
    },
    {
      headers: corsHeaders(request),
    },
  );
}

function parseLimit(value: string | null) {
  const parsed = value ? Number.parseInt(value, 10) : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function parseLevel(value: string | null) {
  return value === "debug" ||
    value === "info" ||
    value === "log" ||
    value === "warn" ||
    value === "error"
    ? value
    : undefined;
}
