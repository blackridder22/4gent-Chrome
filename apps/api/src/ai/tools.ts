import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  hasUsableContext,
  hasUsableMemory,
  type BrowserContextPayload,
  type PersonalizationMemory,
  type ToolPolicy,
} from "@4gent/shared";

export function createAgentTools({
  context,
  memory,
  toolPolicy,
}: {
  context?: BrowserContextPayload;
  memory?: PersonalizationMemory;
  toolPolicy: ToolPolicy;
}) {
  const requireApproval = toolPolicy.requireApprovalForActions;

  return {
    getCurrentBrowserContext: tool({
      description:
        "Read the browser context currently provided by the Chrome side panel, including current tab, selected text, page excerpt, and open tabs when available.",
      inputSchema: z.object({}),
      execute: withToolLogging("getCurrentBrowserContext", async () => ({
        hasContext: hasUsableContext(context),
        context: context ?? null,
      })),
    }),
    summarizeCurrentPageContext: tool({
      description:
        "Create a compact structured summary of the provided current page context. Use this before answering when page context is large.",
      inputSchema: z.object({}),
      execute: withToolLogging("summarizeCurrentPageContext", async () => ({
        hasContext: hasUsableContext(context),
        tab: context?.tab ?? null,
        selectionPreview: compactText(context?.selection?.text),
        pageExcerptPreview: compactText(context?.pageExcerpt?.text),
        openTabs: context?.tabs?.slice(0, 30) ?? [],
      })),
    }),
    searchOpenTabs: tool({
      description:
        "Search the currently open tabs by title or URL. This only uses tab metadata already provided by the extension.",
      inputSchema: z.object({
        query: z.string().trim().min(1).describe("Text to search for in tab titles or URLs."),
      }),
      execute: withToolLogging("searchOpenTabs", async ({ query }) => {
        const normalizedQuery = query.toLowerCase();
        const tabs = context?.tabs ?? [];

        return {
          query,
          matches: tabs
            .filter((tab) =>
              [tab.title, tab.url]
                .filter(Boolean)
                .some((value) => value?.toLowerCase().includes(normalizedQuery)),
            )
            .slice(0, 20),
        };
      }),
    }),
    readMemory: tool({
      description:
        "Read the user's enabled personalization memory that was explicitly provided with this request.",
      inputSchema: z.object({}),
      execute: withToolLogging("readMemory", async () => ({
        hasMemory: hasUsableMemory(memory),
        memory: hasUsableMemory(memory) ? memory : null,
      })),
    }),
    proposeMemoryUpdate: tool({
      description:
        "Propose an update to the user's personalization memory. This requires user approval and returns a proposed change; it does not silently mutate storage.",
      inputSchema: z.object({
        profile: z.string().trim().optional(),
        preferences: z.array(z.string().trim().min(1)).optional(),
        facts: z.array(z.string().trim().min(1)).optional(),
        reason: z.string().trim().min(1),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("proposeMemoryUpdate", async (input) => ({
        status: "proposed",
        message:
          "The memory update was approved by the user. The extension UI can apply this proposal to Chrome local memory.",
        proposal: input,
      })),
    }),
    createImage: tool({
      description:
        "Request image generation from a prompt. This is approval-gated and currently returns a queued placeholder until provider-specific image generation is wired.",
      inputSchema: z.object({
        prompt: z.string().trim().min(1),
        style: z.string().trim().optional(),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("createImage", async (input) => ({
        status: "not_configured",
        message: "Image generation tool approval works, but image provider execution is not configured yet.",
        request: input,
      })),
    }),
    createVideo: tool({
      description:
        "Request video generation from a prompt. This is approval-gated and currently returns a queued placeholder until provider-specific video generation is wired.",
      inputSchema: z.object({
        prompt: z.string().trim().min(1),
        durationSeconds: z.number().int().min(1).max(30).optional(),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("createVideo", async (input) => ({
        status: "not_configured",
        message: "Video generation tool approval works, but video provider execution is not configured yet.",
        request: input,
      })),
    }),
    openUrlOrNavigate: tool({
      description:
        "Ask the extension to open or navigate to a URL. This is approval-gated and currently returns an instruction for the UI rather than navigating from the backend.",
      inputSchema: z.object({
        url: z.string().url(),
        target: z.enum(["current-tab", "new-tab"]).default("new-tab"),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("openUrlOrNavigate", async (input) => ({
        status: "requires_client_execution",
        action: "openUrlOrNavigate",
        request: input,
      })),
    }),
    copyToClipboard: tool({
      description:
        "Ask the extension to copy text to the clipboard. This is approval-gated and currently returns an instruction for the UI.",
      inputSchema: z.object({
        text: z.string().min(1),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("copyToClipboard", async (input) => ({
        status: "requires_client_execution",
        action: "copyToClipboard",
        request: { textLength: input.text.length },
      })),
    }),
  } satisfies ToolSet;
}

function compactText(value?: string) {
  if (!value?.trim()) {
    return null;
  }

  return value.trim().slice(0, 1200);
}

function withToolLogging<INPUT, OUTPUT>(
  name: string,
  execute: (input: INPUT) => Promise<OUTPUT>,
) {
  return async (input: INPUT) => {
    const startedAt = Date.now();

    try {
      const output = await execute(input);
      console.info("Agent tool completed", {
        tool: name,
        durationMs: Date.now() - startedAt,
        status: "completed",
        input: describeToolInput(input),
      });
      return output;
    } catch (error) {
      console.error("Agent tool failed", {
        tool: name,
        durationMs: Date.now() - startedAt,
        status: "failed",
        input: describeToolInput(input),
        error,
      });
      throw error;
    }
  };
}

function describeToolInput(input: unknown) {
  return {
    keys:
      input && typeof input === "object" && !Array.isArray(input)
        ? Object.keys(input as Record<string, unknown>).sort()
        : [],
    approxSize: approximateJsonSize(input),
  };
}

function approximateJsonSize(value: unknown) {
  try {
    return JSON.stringify(value)?.length ?? 0;
  } catch {
    return 0;
  }
}
