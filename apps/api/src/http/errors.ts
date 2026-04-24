import { corsHeaders } from "./cors";

export function jsonError(request: Request, status: number, message: string) {
  return Response.json(
    { error: message },
    {
      status,
      headers: corsHeaders(request),
    },
  );
}
