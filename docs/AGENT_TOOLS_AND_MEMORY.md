# Agent Tools And Memory

AgentChrome4 now has three agentic building blocks:

- Voice transcription through `POST /api/transcribe`.
- Chrome-local personalization memory sent with chat requests only when enabled.
- AI SDK `ToolLoopAgent` chat streaming with tool approval support.

## Memory

Memory is stored in `chrome.storage.local` under `4gent:memory:v1`.

```ts
type PersonalizationMemory = {
  enabled: boolean;
  profile: string;
  preferences: string[];
  facts: string[];
  updatedAt: number;
};
```

The backend treats memory as request context only. It does not persist, merge, or
silently update memory. The `proposeMemoryUpdate` tool is approval-gated and
returns a proposal that the UI can later apply explicitly.

Before sending memory to the backend, the extension compacts the request copy:
profile is capped at 1,500 characters, preferences and facts are capped at 20
items each, and each item is capped at 300 characters. Saved memory is not
mutated by this compaction.

## Tools

Read-only tools execute automatically:

- `getCurrentBrowserContext`
- `summarizeCurrentPageContext`
- `searchOpenTabs`
- `readMemory`

Action tools require approval:

- `proposeMemoryUpdate`
- `createImage`
- `createVideo`
- `openUrlOrNavigate`
- `copyToClipboard`

Image, video, navigation, and clipboard tools currently return structured
placeholders or client-execution instructions. This establishes the approval and
streaming path before wiring provider-specific media generation or browser
mutation behavior.

The extension chooses the active tool set per request:

- `auto`: cloud models receive the default read-only/memory tool set, plus a
  slash-selected tool when present. Ollama receives only the slash-selected tool.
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
