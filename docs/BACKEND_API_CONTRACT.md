# Agent Chrome Backend API Contract

This file is the integration contract between the Chrome side panel UI and the external Next.js backend.

The extension must call only this backend. It must not call OpenAI, Google,
Anthropic, Perplexity, MoonshotAI, xAI, or Ollama directly. For local-first use,
provider API keys may be saved in `chrome.storage.local` and sent transiently
only for the selected model provider. Backend environment keys still work as a
fallback.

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
  "ollamaReachable": true,
  "models": [
    {
      "id": "ollama/qwen2.5:latest",
      "label": "qwen2.5:latest",
      "description": "Installed local Ollama model",
      "provider": "ollama",
      "supportsReasoning": true,
      "reasoningControl": "toggle",
      "supportsTools": true,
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
      "supportsReasoning": true,
      "reasoningControl": "effort",
      "supportsTools": true,
      "configured": false,
      "installed": true
    }
  ]
}
```

UI guidance:

- Use this route to populate the model selector.
- Show cloud models as enabled when `configured` is true or a local provider key
  exists in `chrome.storage.local`.
- Show cloud models as disabled when neither backend env nor local key exists.
- Show Ollama models only when returned by the local Ollama server.
- If no Ollama models are returned, the backend still includes the configured
  default Ollama model as disabled, with a description explaining whether Ollama
  is unreachable or the model is missing.
- Show reasoning controls when `supportsReasoning` is true. `reasoningControl`
  is `"effort"` for effort dropdowns, `"toggle"` for on/off thinking, and
  `"none"` otherwise.
- Treat missing `supportsTools` as tool support; disable tool badges only when
  `supportsTools` is explicitly false.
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
      credential,
      imageCredential,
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
  memory?: {
    enabled: boolean;
    provider: "agent-chrome-mem" | "supermemory";
    profile: string;
    preferences: string[];
    facts: string[];
    supermemory: {
      containerTag: string;
      baseUrl: string;
    };
    updatedAt: number;
  };
  memoryCredential?: {
    provider: "supermemory";
    apiKey: string;
    source: "chrome-storage";
  };
  toolPolicy?: {
    requireApprovalForActions: boolean;
  };
  activeTools?: string[];
  reasoningEffort?: "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
  credential?: {
    provider: CloudProvider;
    apiKey: string;
    source: "chrome-storage";
  };
  imageCredential?: {
    provider: "openai" | "google";
    apiKey: string;
    source: "chrome-storage";
  };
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
  "modelId": "openai/gpt-5.4",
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
  },
  "credential": {
    "provider": "openai",
    "apiKey": "sk-...",
    "source": "chrome-storage"
  }
}
```

The backend runs chat through an AI SDK `ToolLoopAgent`. Read-only tools may run
automatically. Action tools, such as memory create/update/delete/merge,
navigation, clipboard, image, or video actions, request approval through the AI
SDK UI stream before execution.
`createImage` uses AI SDK `generateImage` with OpenAI or Google image models.
The backend chooses `IMAGE_MODEL_ID` or `IMAGE_MODEL` when configured, then
falls back to `openai/gpt-image-1` or `google/imagen-4.0-generate-001` when a
Google image credential is supplied. The extension may send `imageCredential`
separately from the selected chat model credential, so image generation can work
while chatting with a non-image provider.
When `reasoningEffort` is present for an Ollama model, the backend sends
`think: true` to Ollama. Ollama does not receive effort intensity values.

When `memory.enabled` is true, the backend injects provider-aware memory
instructions into the system prompt. Built-in `agent-chrome-mem` memory is owned
by the extension and stored in Chrome-local structured records; the backend does
not persist it. Built-in memory exposes `readMemory`, `createMemory`,
`updateMemory`, `deleteMemory`, and `mergeMemories`. Supermemory uses
`memoryCredential` or `SUPERMEMORY_API_KEY`, and exposes `searchMemories`,
`getProfile`, and approval-gated `addMemory` tools. The extension compacts
memory before sending it to keep request size bounded.

## Voice Transcription

```txt
POST /api/transcribe
```

Transcribes side-panel microphone audio. The extension records audio with
`MediaRecorder`, sends base64/data-URL audio to the backend, and inserts the
returned transcript into the composer. It does not auto-send the chat message.

Request:

```ts
type TranscriptionRequest = {
  audio: string;
  mediaType?: string;
  credential?: {
    provider: "openai";
    apiKey: string;
    source: "chrome-storage";
  };
};
```

Response:

```json
{
  "text": "Transcript text",
  "language": "en",
  "durationInSeconds": 12.4
}
```

Errors are normalized as `{ "error": "message" }`. Missing OpenAI credentials
return HTTP 400. Empty transcripts return HTTP 422.

Omit `credential` for Ollama models. For cloud models, send at most one
credential and only when it matches the selected model provider.

## Conversation Title

```txt
POST /api/title
```

Generates a short AI title for local history after a chat response finishes.
The extension should keep a local fallback title when this request fails. For
Ollama chats, the extension uses the local fallback by default and does not call
this route.

Request:

```ts
type TitleRequest = {
  modelId?: ModelId;
  userText: string;
  assistantText?: string;
  credential?: {
    provider: CloudProvider;
    apiKey: string;
    source: "chrome-storage";
  };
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
openai/gpt-5.3-codex
google/gemini-3.1-pro-preview
google/gemini-3-flash-preview
google/gemma-4-31b
anthropic/claude-opus-4-7
anthropic/claude-mythos-20260407
anthropic/claude-opus-4-6
perplexity/sonar-reasoning-pro
perplexity/sonar-pro
perplexity/sonar
moonshotai/kimi-k2.6
moonshotai/kimi-v1.5
xai/grok-4.3-beta
xai/grok-4.2
xai/grok-4
```

The shared registry is in `packages/shared/src/models.ts`. The UI should import that registry for local type safety, but should prefer `GET /api/models` at runtime because it includes backend configuration state.

## Backend Environment

For local no-cost testing:

```bash
DEFAULT_MODEL_ID=ollama/qwen2.5:latest
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_KEEP_ALIVE=2m
OLLAMA_MAX_AGENT_STEPS=3
CLOUD_MAX_AGENT_STEPS=6
```

For cloud providers:

```bash
OPENAI_API_KEY=
GOOGLE_GENERATIVE_AI_API_KEY=
ANTHROPIC_API_KEY=
PERPLEXITY_API_KEY=
MOONSHOT_API_KEY=
XAI_API_KEY=
SUPERMEMORY_API_KEY=
TRANSCRIPTION_MODEL=openai/gpt-4o-mini-transcribe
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
pnpm --filter @agent-chrome/api exec next dev --port 3001
```

If it keeps happening, stop the server, remove the API build cache, and restart:

```bash
rm -rf apps/api/.next
pnpm --filter @agent-chrome/api exec next dev --port 3001
```

## Source References

- AI SDK providers: https://ai-sdk.dev/providers/ai-sdk-providers
- AI SDK UI `useChat`: https://v6.ai-sdk.dev/docs/reference/ai-sdk-ui/use-chat
- AI SDK `streamText`: https://v6.ai-sdk.dev/docs/reference/ai-sdk-core/stream-text
- Ollama provider: https://github.com/jagreehal/ai-sdk-ollama
