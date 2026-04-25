# 4gent Backend API Contract

This file is the integration contract between the Chrome side panel UI and the external Next.js backend.

The extension must call only this backend. It must not call OpenAI, Google, Anthropic, Perplexity, MoonshotAI, xAI, or Ollama directly. Provider API keys stay in `apps/api/.env.local`, never in the extension bundle.

## Base URL

Development:

```txt
VITE_API_URL=http://localhost:3001
```

Production:

```txt
VITE_API_URL=https://your-api-host.example
```

The side panel should build endpoint URLs from `VITE_API_URL`.

## Health Check

```txt
GET /api/health
```

Use this for smoke checks only. It does not validate that a provider key or Ollama model is usable.

## Model Discovery

```txt
GET /api/models
```

Returns the backend-approved cloud model list plus the live local Ollama model
state. Ollama models are discovered from the local Ollama server via
`OLLAMA_BASE_URL/api/tags`; they are not guessed or hardcoded by the UI.

Example response:

```json
{
  "defaultModelId": "ollama/qwen2.5:latest",
  "installedOllamaModels": ["qwen2.5:latest", "qwen3:4b"],
  "models": [
    {
      "id": "ollama/qwen2.5:latest",
      "label": "qwen2.5:latest",
      "description": "Installed local Ollama model",
      "provider": "ollama",
      "configured": true,
      "installed": true
    },
    {
      "id": "ollama/qwen3:4b",
      "label": "qwen3:4b",
      "description": "Installed local Ollama model",
      "provider": "ollama",
      "configured": true,
      "installed": true
    },
    {
      "id": "openai/gpt-5.5",
      "label": "GPT-5.5",
      "description": "OpenAI general purpose reasoning",
      "provider": "openai",
      "requiresApiKeyEnv": "OPENAI_API_KEY",
      "configured": false,
      "installed": true
    }
  ]
}
```

UI guidance:

- Use this route to populate the model selector.
- Show cloud models as disabled or warning-marked when `configured` is `false`.
- Show Ollama models only when returned by the local Ollama server.
- The backend allows any model id shaped like `ollama/<model-name>`, but the
  selector should prefer the live `/api/models` response.

## Chat Streaming

```txt
POST /api/chat
```

The response is an AI SDK UI message stream. The UI should let AI SDK UI handle the stream; do not manually parse it as JSON.

Recommended AI SDK UI setup:

```ts
import { DefaultChatTransport, useChat } from "@ai-sdk/react";

const apiUrl = import.meta.env.VITE_API_URL;

const chat = useChat({
  transport: new DefaultChatTransport({
    api: `${apiUrl}/api/chat`,
  }),
});
```

When sending a message, include backend-specific fields in the request body:

```ts
chat.sendMessage(
  { text },
  {
    body: {
      modelId,
      quickActionId,
      context,
    },
  },
);
```

Request body shape after AI SDK merges the message state:

```ts
type ChatRequest = {
  messages: UIMessage[];
  modelId?: ModelId;
  quickActionId?: QuickActionId;
  context?: BrowserContextPayload;
};
```

Example request:

```json
{
  "messages": [
    {
      "id": "msg-1",
      "role": "user",
      "parts": [{ "type": "text", "text": "Summarize this" }]
    }
  ],
  "modelId": "ollama/qwen2.5:latest",
  "quickActionId": "summarize-text",
  "context": {
    "tab": {
      "id": 123,
      "title": "Example page",
      "url": "https://example.com/article",
      "favIconUrl": "https://example.com/favicon.ico"
    },
    "selection": {
      "text": "Selected text from the current page.",
      "sourceUrl": "https://example.com/article"
    },
    "pageExcerpt": {
      "text": "Short readable page excerpt.",
      "strategy": "visible-text",
      "truncated": false
    }
  }
}
```

## Conversation Title

```txt
POST /api/title
```

Generates a short AI title for local history after a chat response finishes.
The extension should keep a local fallback title when this request fails.

Request:

```ts
type TitleRequest = {
  modelId?: ModelId;
  userText: string;
  assistantText?: string;
};
```

Response:

```json
{ "title": "Short Useful Title" }
```

## Supported Model IDs

Model ids use a provider prefix:

```txt
ollama/qwen2.5:latest
openai/gpt-5.5
openai/gpt-5.4
openai/gpt-5.4-mini
google/gemini-3.1-pro
google/gemini-3-flash
google/gemini-3.1-flash-lite
anthropic/claude-opus-4-7
anthropic/claude-sonnet-4-6
anthropic/claude-haiku-4-5
perplexity/sonar-deep-research
perplexity/sonar-reasoning-pro
perplexity/sonar-reasoning
perplexity/sonar-pro
perplexity/sonar
moonshotai/kimi-k2.6
moonshotai/kimi-k2.5
moonshotai/kimi-k2
moonshotai/kimi-k2-thinking
xai/grok-4-0709
xai/grok-4
xai/grok-4-fast-reasoning
xai/grok-3
xai/grok-3-mini
```

The shared registry is in `packages/shared/src/models.ts`. The UI should import that registry for local type safety, but should prefer `GET /api/models` at runtime because it includes backend configuration state.

## Backend Environment

For local no-cost testing:

```bash
DEFAULT_MODEL_ID=ollama/qwen2.5:latest
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_KEEP_ALIVE=10m
```

For cloud providers:

```bash
OPENAI_API_KEY=
GOOGLE_GENERATIVE_AI_API_KEY=
ANTHROPIC_API_KEY=
PERPLEXITY_API_KEY=
MOONSHOT_API_KEY=
XAI_API_KEY=
```

CORS:

```bash
ALLOWED_EXTENSION_ORIGINS=*
```

For production, replace `*` with the final Chrome extension origin:

```bash
ALLOWED_EXTENSION_ORIGINS=chrome-extension://your-extension-id
```

## Ollama Testing

Start Ollama:

```bash
ollama serve
```

Pull the default model:

```bash
ollama pull qwen2.5
```

Smoke-test installed local models without spending money:

```bash
curl http://127.0.0.1:11434/api/tags
curl http://localhost:3001/api/models
```

## Error Meanings

`model 'qwen2.5:latest' not found`

The backend reached Ollama, but the model is not pulled. Run `ollama pull qwen2.5` or select another installed `ollama/<model>`.

`fetch failed`, `ECONNREFUSED`, or empty `installedOllamaModels`

Ollama is not running or `OLLAMA_BASE_URL` is wrong.

`Invalid chat request.`

The UI request shape does not match `ChatRequest`. Check that `messages` is present and that `modelId`, `quickActionId`, and `context` match shared schemas.

HTML response containing `components.ComponentMod.handler is not a function`

This is a Next.js dev-server route compilation failure, not a normal chat response. Restart the API dev server:

```bash
pnpm --filter @4gent/api exec next dev --port 3001
```

If it keeps happening, stop the server, remove the API build cache, and restart:

```bash
rm -rf apps/api/.next
pnpm --filter @4gent/api exec next dev --port 3001
```

## Source References

- AI SDK providers: https://ai-sdk.dev/providers/ai-sdk-providers
- AI SDK UI `useChat`: https://v6.ai-sdk.dev/docs/reference/ai-sdk-ui/use-chat
- AI SDK `streamText`: https://v6.ai-sdk.dev/docs/reference/ai-sdk-core/stream-text
- Ollama provider: https://github.com/jagreehal/ai-sdk-ollama
