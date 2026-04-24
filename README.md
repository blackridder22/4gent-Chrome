# 4gent Chrome

Monorepo for the 4gent Chrome side panel extension and its external AI backend.

## Backend Lane

The backend is a Next.js API app in `apps/api`. It exposes:

- `POST /api/chat` for AI SDK UI message streaming.
- `OPTIONS /api/chat` for extension-friendly CORS preflight.
- `GET /api/health` for smoke checks.

Shared request schemas live in `packages/shared` so the extension UI can send the same typed browser context payload that the backend validates.

## Development

```bash
pnpm install
cp apps/api/.env.example apps/api/.env.local
pnpm dev
```

Set these values in `apps/api/.env.local`:

```bash
AI_GATEWAY_API_KEY=your_vercel_ai_gateway_key
DEFAULT_MODEL_ID=anthropic/claude-sonnet-4.6
ALLOWED_EXTENSION_ORIGINS=*
```

For a packed Chrome extension, replace `ALLOWED_EXTENSION_ORIGINS=*` with the final extension origin:

```bash
ALLOWED_EXTENSION_ORIGINS=chrome-extension://your-extension-id
```

## UI Request Contract

The side panel should call `POST /api/chat` with AI SDK `messages` plus optional browser context:

```json
{
  "messages": [
    {
      "id": "message-id",
      "role": "user",
      "parts": [{ "type": "text", "text": "Summarize this" }]
    }
  ],
  "modelId": "anthropic/claude-sonnet-4.6",
  "quickActionId": "summarize-text",
  "context": {
    "tab": {
      "title": "Page title",
      "url": "https://example.com"
    },
    "selection": {
      "text": "Selected text from the page",
      "sourceUrl": "https://example.com"
    },
    "pageExcerpt": {
      "text": "Readable page excerpt",
      "strategy": "visible-text",
      "truncated": false
    }
  }
}
```
