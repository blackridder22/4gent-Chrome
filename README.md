# Agent Chrome

Monorepo for Agent Chrome v4, publicly branded as 4gent in this release, and its external AI backend.

## Backend Lane

The backend is a Next.js API app in `apps/api`. It exposes:

- `POST /api/chat` for AI SDK UI message streaming.
- `POST /api/transcribe` for voice input transcription.
- `OPTIONS /api/chat` for extension-friendly CORS preflight.
- `GET /api/models` for the backend-approved provider/model registry.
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
DEFAULT_MODEL_ID=ollama/qwen2.5:latest
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_KEEP_ALIVE=10m
ALLOWED_EXTENSION_ORIGINS=*
OPENAI_API_KEY=
GOOGLE_GENERATIVE_AI_API_KEY=
ANTHROPIC_API_KEY=
PERPLEXITY_API_KEY=
MOONSHOT_API_KEY=
XAI_API_KEY=
TRANSCRIPTION_MODEL=openai/gpt-4o-mini-transcribe
```

For no-cost local testing, run Ollama and pull the default model:

```bash
ollama serve
ollama pull qwen2.5
```

Cloud models are available by setting `DEFAULT_MODEL_ID` or the UI model selector to an approved non-Ollama model and providing that provider's API key.
Voice transcription uses OpenAI by default and can use the OpenAI key saved in extension settings or `OPENAI_API_KEY` on the backend.

The full UI/backend request contract is documented in `docs/BACKEND_API_CONTRACT.md`.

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
  "modelId": "ollama/qwen2.5:latest",
  "quickActionId": "summarize-text",
  "memory": {
    "enabled": true,
    "profile": "Prefer concise technical answers.",
    "preferences": ["Use TypeScript examples"],
    "facts": ["I am building Agent Chrome v4"],
    "updatedAt": 1766600000000
  },
  "toolPolicy": {
    "requireApprovalForActions": true
  },
  "activeTools": ["getCurrentBrowserContext", "readMemory"],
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
