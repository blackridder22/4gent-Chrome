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
AI_GATEWAY_API_KEY=
DEFAULT_MODEL_ID=ollama/llama3.2
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_KEEP_ALIVE=10m
ALLOWED_EXTENSION_ORIGINS=*
```

For no-cost local testing, run Ollama and pull the default model:

```bash
ollama serve
ollama pull llama3.2
```

AI Gateway models remain available by setting `DEFAULT_MODEL_ID` or the UI model selector to an approved non-Ollama model and providing `AI_GATEWAY_API_KEY`.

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
  "modelId": "ollama/llama3.2",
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
