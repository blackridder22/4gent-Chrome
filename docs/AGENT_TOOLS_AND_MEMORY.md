# Agent Tools And Memory

Agent Chrome v4 now has three agentic building blocks:

- Voice transcription through `POST /api/transcribe`.
- Personalization memory through either built-in Chrome-local storage
  (`agent-chrome-mem`) or Supermemory.
- AI SDK `ToolLoopAgent` chat streaming with tool approval support.

## Memory

Memory settings are stored in `chrome.storage.local` under `agent-chrome:memory:v1`.
The selected provider is `agent-chrome-mem` by default.

```ts
type PersonalizationMemory = {
  enabled: boolean;
  provider: "agent-chrome-mem" | "supermemory";
  profile: string;
  preferences: string[];
  facts: string[];
  entries: Array<{
    id: string;
    kind: "profile" | "preference" | "fact" | "instruction" | "project";
    text: string;
    source: "user" | "assistant";
    status: "active" | "archived";
    confidence: number;
    tags: string[];
    reason: string;
    createdAt: number;
    updatedAt: number;
    lastUsedAt: number;
  }>;
  supermemory: {
    containerTag: string;
    baseUrl: string;
  };
  updatedAt: number;
};
```

For built-in memory, the backend treats memory as request context and operation
intent only. The extension owns persistence. The backend exposes
`readMemory`, `createMemory`, `updateMemory`, `deleteMemory`, and
`mergeMemories`; write operations are approval-gated and return normalized
operations that the extension applies to Chrome-local memory records.

For Supermemory, the API key is stored separately under
`agent-chrome:supermemory-api-key:v1` and is sent transiently as `memoryCredential`.
The key is never included in exported memory JSON or prompt memory. The backend
can also use `SUPERMEMORY_API_KEY` as an environment fallback. Supermemory
enables `searchMemories`, `getProfile`, and approval-gated `addMemory`.

Before sending memory to the backend, the extension compacts the request copy:
profile is capped at 1,500 characters, preferences and facts are capped at 20
items each, local records are capped at 50, and each item is capped at 300
characters. Saved memory is not mutated by this compaction.

## Tools

Read-only tools execute automatically:

- `getCurrentBrowserContext`
- `summarizeCurrentPageContext`
- `searchOpenTabs`
- `readMemory`
- `searchMemories`
- `getProfile`

Action tools require approval:

- `createMemory`
- `updateMemory`
- `deleteMemory`
- `mergeMemories`
- `addMemory`
- `createImage`
- `createVideo`
- `openUrlOrNavigate`
- `copyToClipboard`

`createImage` is wired to AI SDK `generateImage` with OpenAI or Google image
models. It uses `IMAGE_MODEL_ID` or `IMAGE_MODEL` when configured, otherwise it
falls back to OpenAI `gpt-image-1` or Google `imagen-4.0-generate-001` when the
request carries a Google image credential. Generated image data is shown live in
the side panel and stripped from persisted chat history.

Video, navigation, and clipboard tools currently return structured placeholders
or client-execution instructions. This establishes the approval and streaming
path before wiring provider-specific video generation or non-Chrome browser
mutation behavior.

The extension chooses the active tool set per request:

- `auto`: cloud and Ollama models receive the default read-only/memory tool set,
  plus a slash-selected tool when present. `createImage` is also sent when the
  user clearly asks to create or generate an image.
- `slash-only`: only the matching slash command tool is sent.
- `off`: no tools are sent.

The side panel renders compact tool status and approval cards. It does not show
raw tool input or raw tool output in the chat transcript.

## Safety

Tool logs include tool name, duration, status, input keys, and approximate input
size. They must not include provider API keys, full memory dumps, URLs,
clipboard text, prompts, raw uploaded files, or large page excerpts.

Stored chat history is sanitized before writing to `chrome.storage.local`: only
the last 30 messages per thread and 20 sessions are kept, reasoning parts are
dropped, tool inputs/large outputs are stripped, data URLs are removed from file
parts, and long text is truncated.

## Retrieval Roadmap

Embeddings are intentionally deferred while memory remains small and Chrome-local.
Add AI SDK `embed` or `embedMany` once memory grows beyond simple prompt
injection. Add AI SDK `rerank` only when top-k embedding recall needs better
ordering.
