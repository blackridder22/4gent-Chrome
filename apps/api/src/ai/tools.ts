import {
  addMemoryTool,
  getProfileTool,
  searchMemoriesTool,
} from "@supermemory/tools/ai-sdk";
import { generateImage, tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  defaultSupermemorySettings,
  hasUsableContext,
  localMemoryEntryKinds,
  localMemoryOperationSchema,
  type BrowserContextPayload,
  type LocalMemoryEntry,
  type LocalMemoryEntryKind,
  type LocalMemoryOperation,
  type MemoryCredential,
  type PersonalizationMemory,
  type ProviderCredential,
  type SupermemorySettings,
  type ToolPolicy,
} from "@agent-chrome/shared";
import { resolveImageModel } from "./models";
import { agentSkills, getAgentSkill } from "./skills";

const chromeSnapshotIdSchema = z
  .string()
  .min(1)
  .describe("The snapshotId returned by the latest take_snapshot result for the selected page.");

export function createAgentTools({
  context,
  imageCredential,
  memory,
  memoryCredential,
  toolPolicy,
}: {
  context?: BrowserContextPayload;
  imageCredential?: ProviderCredential;
  memory?: PersonalizationMemory;
  memoryCredential?: MemoryCredential;
  toolPolicy: ToolPolicy;
}) {
  const requireApproval = toolPolicy.requireApprovalForActions;

  const baseTools = {
    loadSkill: tool({
      description:
        "Load a built-in Agent Chrome skill to get specialized workflow instructions. Use browser-control before using Chrome browser-control tools.",
      inputSchema: z.object({
        name: z
          .enum(["browser-control"])
          .describe("The skill name to load."),
      }),
      execute: withToolLogging("loadSkill", async ({ name }) => {
        const skill = getAgentSkill(name);

        if (!skill) {
          return {
            ok: false,
            availableSkills: agentSkills,
            message: `Skill ${name} is not available.`,
          };
        }

        return {
          ok: true,
          skillDirectory: "builtin://agent-chrome/skills/browser-control",
          name: skill.name,
          description: skill.description,
          content: skill.content,
        };
      }),
    }),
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
        "Read or search enabled agent-chrome-mem local memory records. Use this before answering when durable preferences, identity, projects, instructions, or prior context could improve the response. The output includes stable memory IDs for update/delete/merge operations.",
      inputSchema: z.object({
        query: z.string().trim().optional(),
        kinds: z.array(z.enum(localMemoryEntryKinds)).optional(),
        includeArchived: z.boolean().optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: withToolLogging("readMemory", async (input) => {
        const entries = getLocalMemoryEntries(memory, {
          query: input.query,
          kinds: input.kinds,
          includeArchived: input.includeArchived,
          limit: input.limit,
        });

        return {
          hasMemory: entries.length > 0,
          provider: memory?.provider ?? "agent-chrome-mem",
          entries,
          total: getLocalMemoryEntries(memory, { includeArchived: true }).length,
        };
      }),
    }),
    createMemory: tool({
      description:
        "Create a new agent-chrome-mem local memory record when the user shares stable future-use information: preferences, identity/work style, durable instructions, recurring projects, facts, or corrections. Requires user approval and never stores secrets, credentials, one-off tasks, or raw pasted content.",
      inputSchema: z.object({
        kind: z.enum(localMemoryEntryKinds).default("fact"),
        text: z.string().trim().min(1).max(1000),
        tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
        confidence: z.number().min(0).max(1).optional(),
        reason: z.string().trim().min(1),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("createMemory", async (input) =>
        memoryOperationOutput({
          type: "create",
          kind: input.kind,
          text: input.text,
          tags: input.tags,
          confidence: input.confidence,
          reason: input.reason,
        }),
      ),
    }),
    updateMemory: tool({
      description:
        "Update a specific agent-chrome-mem local memory record by ID. Call readMemory first if you do not know the ID. Requires user approval.",
      inputSchema: z.object({
        id: z.string().trim().min(1),
        kind: z.enum(localMemoryEntryKinds).optional(),
        text: z.string().trim().min(1).max(1000).optional(),
        tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
        confidence: z.number().min(0).max(1).optional(),
        reason: z.string().trim().min(1),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("updateMemory", async (input) =>
        memoryOperationOutput({
          type: "update",
          id: input.id,
          kind: input.kind,
          text: input.text,
          tags: input.tags,
          confidence: input.confidence,
          reason: input.reason,
        }),
      ),
    }),
    deleteMemory: tool({
      description:
        "Delete a specific agent-chrome-mem local memory record by ID when it is wrong, stale, sensitive, or no longer useful. Call readMemory first if you do not know the ID. Requires user approval.",
      inputSchema: z.object({
        id: z.string().trim().min(1),
        reason: z.string().trim().min(1),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("deleteMemory", async (input) =>
        memoryOperationOutput({
          type: "delete",
          id: input.id,
          reason: input.reason,
        }),
      ),
    }),
    mergeMemories: tool({
      description:
        "Merge duplicate or conflicting agent-chrome-mem records into one cleaner memory. Call readMemory first and pass the source IDs. Requires user approval.",
      inputSchema: z.object({
        ids: z.array(z.string().trim().min(1)).min(2).max(10),
        kind: z.enum(localMemoryEntryKinds).default("fact"),
        text: z.string().trim().min(1).max(1000),
        tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
        confidence: z.number().min(0).max(1).optional(),
        reason: z.string().trim().min(1),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("mergeMemories", async (input) =>
        memoryOperationOutput({
          type: "merge",
          ids: input.ids,
          kind: input.kind,
          text: input.text,
          tags: input.tags,
          confidence: input.confidence,
          reason: input.reason,
        }),
      ),
    }),
    createImage: tool({
      description:
        "Generate an image from a prompt using the configured OpenAI or Google image provider. Requires approval because image generation can spend provider credits.",
      inputSchema: z.object({
        prompt: z
          .string()
          .trim()
          .min(1)
          .max(4000)
          .describe("The complete image prompt. Include subject, composition, style, lighting, and important constraints."),
        style: z
          .string()
          .trim()
          .max(500)
          .optional()
          .describe("Optional concise visual style guidance."),
        model: z
          .string()
          .trim()
          .optional()
          .describe("Optional image model id, such as openai/gpt-image-1 or google/imagen-4.0-generate-001."),
        size: z
          .enum(["1024x1024", "1536x1024", "1024x1536", "1792x1024", "1024x1792"])
          .optional()
          .describe("Optional output size. Best for OpenAI image models."),
        aspectRatio: z
          .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"])
          .optional()
          .describe("Optional output aspect ratio. Best for Google image models."),
        count: z.number().int().min(1).max(2).optional(),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("createImage", async (input) => {
        try {
          const resolved = resolveImageModel({
            credential: imageCredential,
            modelId: input.model,
          });
          const prompt = [
            input.prompt,
            input.style ? `Style: ${input.style}` : undefined,
          ]
            .filter(Boolean)
            .join("\n\n");
          const { images, warnings, usage } = await generateImage({
            model: resolved.model,
            prompt,
            n: input.count ?? 1,
            ...getImageDimensions({
              provider: resolved.provider,
              size: input.size,
              aspectRatio: input.aspectRatio,
            }),
          });

          return {
            status: "completed",
            message: `Generated ${images.length} image${images.length === 1 ? "" : "s"}.`,
            provider: resolved.provider,
            model: resolved.modelId,
            prompt: input.prompt,
            images: images.map((image, index) => ({
              id: `generated-image-${Date.now()}-${index + 1}`,
              mediaType: image.mediaType,
              dataUrl: `data:${image.mediaType};base64,${image.base64}`,
            })),
            warnings: warnings.map(formatImageWarning).filter(Boolean),
            usage,
          };
        } catch (error) {
          return {
            status: "failed",
            message: normalizeToolError(error),
          };
        }
      }),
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
    take_snapshot: tool({
      description:
        "Inspect the selected browser tab and return a text accessibility-style snapshot with element UIDs and a snapshotId. Use this before UID-based browser actions such as click, fill, drag, hover, and upload_file. Always pass the returned snapshotId with those UID actions.",
      inputSchema: z.object({
        verbose: z.boolean().optional(),
        filePath: z.string().optional(),
      }),
    }),
    openAndSnapshot: tool({
      description:
        "Open or navigate to a URL in the user's real browser and immediately capture a fresh snapshot. Prefer this over separate new_page/navigate_page plus take_snapshot when starting browser-control work.",
      inputSchema: z.object({
        url: z.string().url(),
        target: z.enum(["current-tab", "new-tab"]).default("current-tab"),
        background: z.boolean().optional(),
        timeout: z.number().int().nonnegative().optional(),
        verbose: z.boolean().optional(),
      }),
    }),
    clickAndSnapshot: tool({
      description:
        "Click an element by UID from the latest snapshot and immediately return a fresh snapshot. Prefer this over click when the next step depends on page state.",
      inputSchema: z.object({
        snapshotId: chromeSnapshotIdSchema,
        uid: z.string().min(1),
        dblClick: z.boolean().optional(),
        verbose: z.boolean().optional(),
      }),
    }),
    fillAndSnapshot: tool({
      description:
        "Fill an input, textarea, select, or editable element by UID from the latest snapshot and immediately return a fresh snapshot. Prefer this over fill when the next step depends on page state.",
      inputSchema: z.object({
        snapshotId: chromeSnapshotIdSchema,
        uid: z.string().min(1),
        value: z.string(),
        submitKey: z.string().optional(),
        verbose: z.boolean().optional(),
      }),
    }),
    click: tool({
      description:
        "Click an element in the selected browser tab by UID from the latest take_snapshot result. Requires the snapshotId returned by that same take_snapshot call.",
      inputSchema: z.object({
        snapshotId: chromeSnapshotIdSchema,
        uid: z.string().min(1),
        dblClick: z.boolean().optional(),
        includeSnapshot: z.boolean().optional(),
      }),
    }),
    click_at: tool({
      description:
        "Click viewport coordinates in the selected browser tab. Prefer UID-based click when a snapshot UID is available.",
      inputSchema: z.object({
        x: z.number(),
        y: z.number(),
        includeSnapshot: z.boolean().optional(),
      }),
    }),
    drag: tool({
      description:
        "Drag an element from one snapshot UID onto another snapshot UID in the selected browser tab. Requires the snapshotId returned by that same take_snapshot call.",
      inputSchema: z.object({
        snapshotId: chromeSnapshotIdSchema,
        from_uid: z.string().min(1),
        to_uid: z.string().min(1),
        includeSnapshot: z.boolean().optional(),
      }),
    }),
    fill: tool({
      description:
        "Fill an input, textarea, select, or editable element by UID from the latest take_snapshot result. Requires the snapshotId returned by that same take_snapshot call.",
      inputSchema: z.object({
        snapshotId: chromeSnapshotIdSchema,
        uid: z.string().min(1),
        value: z.string(),
        includeSnapshot: z.boolean().optional(),
      }),
    }),
    fill_form: tool({
      description:
        "Fill multiple form elements at once by UID from the latest take_snapshot result. Requires the snapshotId returned by that same take_snapshot call.",
      inputSchema: z.object({
        snapshotId: chromeSnapshotIdSchema,
        elements: z
          .array(
            z.object({
              uid: z.string().min(1),
              value: z.string(),
            }),
          )
          .min(1),
        includeSnapshot: z.boolean().optional(),
      }),
    }),
    handle_dialog: tool({
      description:
        "Accept or dismiss a JavaScript alert, confirm, prompt, or beforeunload dialog in the selected browser tab.",
      inputSchema: z.object({
        action: z.enum(["accept", "dismiss"]),
        promptText: z.string().optional(),
      }),
    }),
    hover: tool({
      description:
        "Hover over an element in the selected browser tab by UID from the latest take_snapshot result. Requires the snapshotId returned by that same take_snapshot call.",
      inputSchema: z.object({
        snapshotId: chromeSnapshotIdSchema,
        uid: z.string().min(1),
        includeSnapshot: z.boolean().optional(),
      }),
    }),
    press_key: tool({
      description:
        'Press a key or key combination in the selected browser tab, such as "Enter", "Tab", "Escape", "Control+A", or "Control+Shift+R". If targeting a page element, pass snapshotId and uid from the latest take_snapshot so the element is focused before pressing.',
      inputSchema: z.object({
        key: z.string().min(1),
        snapshotId: chromeSnapshotIdSchema.optional(),
        uid: z.string().min(1).optional(),
        includeSnapshot: z.boolean().optional(),
      }),
    }),
    type_text: tool({
      description:
        "Type text into the currently focused element in the selected browser tab. If a target is known, pass snapshotId and uid from the latest take_snapshot so the element is focused first. Prefer fill for standard fields.",
      inputSchema: z.object({
        text: z.string(),
        snapshotId: chromeSnapshotIdSchema.optional(),
        uid: z.string().min(1).optional(),
        submitKey: z.string().optional(),
      }),
    }),
    upload_file: tool({
      description:
        "Upload a file through a file input by UID. Requires the snapshotId returned by that same take_snapshot call. Browser extensions cannot upload arbitrary local paths unless the file was selected by the user.",
      inputSchema: z.object({
        snapshotId: chromeSnapshotIdSchema,
        uid: z.string().min(1),
        filePath: z.string().min(1),
        includeSnapshot: z.boolean().optional(),
      }),
    }),
    close_page: tool({
      description:
        "Close a browser tab by pageId. The last open tab is not closed.",
      inputSchema: z.object({
        pageId: z.number().int(),
      }),
    }),
    list_pages: tool({
      description:
        "List open browser tabs and their page IDs. Use select_page to choose the target tab for future Chrome tools.",
      inputSchema: z.object({}),
    }),
    navigate_page: tool({
      description:
        "Navigate the selected browser tab to a URL, back, forward, or reload.",
      inputSchema: z.object({
        type: z.enum(["url", "back", "forward", "reload"]).optional(),
        url: z.string().url().optional(),
        ignoreCache: z.boolean().optional(),
        timeout: z.number().int().nonnegative().optional(),
        handleBeforeUnload: z.enum(["accept", "decline"]).optional(),
        initScript: z.string().optional(),
      }),
    }),
    new_page: tool({
      description:
        "Open a new browser tab. Use this for a new destination; prefer foreground unless the user explicitly asked for a background tab.",
      inputSchema: z.object({
        url: z.string().url(),
        background: z.boolean().optional(),
        isolatedContext: z.string().optional(),
        timeout: z.number().int().nonnegative().optional(),
      }),
    }),
    select_page: tool({
      description:
        "Select a browser tab by pageId as the target for future Chrome tools.",
      inputSchema: z.object({
        pageId: z.number().int(),
        bringToFront: z.boolean().optional(),
      }),
    }),
    wait_for: tool({
      description:
        "Wait briefly until exact visible text appears in the selected browser tab after a known action or navigation. Do not use for guessed URLs or broad page concepts; use take_snapshot to verify page state.",
      inputSchema: z.object({
        text: z.array(z.string().min(1)).min(1),
        timeout: z.number().int().nonnegative().optional(),
      }),
    }),
  } satisfies ToolSet;

  return {
    ...baseTools,
    ...createSupermemoryTools({
      memory,
      memoryCredential,
      requireApproval,
    }),
  } satisfies ToolSet;
}

function createSupermemoryTools({
  memory,
  memoryCredential,
  requireApproval,
}: {
  memory?: PersonalizationMemory;
  memoryCredential?: MemoryCredential;
  requireApproval: boolean;
}): ToolSet {
  if (!memory?.enabled || memory.provider !== "supermemory") {
    return {};
  }

  const apiKey = resolveSupermemoryApiKey(memoryCredential);

  if (!apiKey) {
    return createUnavailableSupermemoryTools(requireApproval);
  }

  const config = createSupermemoryConfig(memory.supermemory);

  return {
    searchMemories: withExternalToolLogging(
      "searchMemories",
      searchMemoriesTool(apiKey, config),
    ),
    getProfile: withExternalToolLogging(
      "getProfile",
      getProfileTool(apiKey, config),
    ),
    addMemory: {
      ...withExternalToolLogging("addMemory", addMemoryTool(apiKey, config)),
      needsApproval: requireApproval,
    },
  } as unknown as ToolSet;
}

function createUnavailableSupermemoryTools(requireApproval: boolean): ToolSet {
  const message =
    "Supermemory is selected, but no Supermemory API key is configured. Save a key in Settings > Memory or set SUPERMEMORY_API_KEY on the backend.";

  return {
    searchMemories: tool({
      description:
        "Search Supermemory. Currently unavailable because no Supermemory API key is configured.",
      inputSchema: z.object({
        informationToGet: z.string().trim().min(1),
        includeFullDocs: z.boolean().optional(),
        limit: z.number().int().positive().optional(),
      }),
      execute: withToolLogging("searchMemories", async () => ({
        success: false,
        error: message,
      })),
    }),
    getProfile: tool({
      description:
        "Read the Supermemory profile. Currently unavailable because no Supermemory API key is configured.",
      inputSchema: z.object({
        containerTag: z.string().trim().optional(),
        query: z.string().trim().optional(),
      }),
      execute: withToolLogging("getProfile", async () => ({
        success: false,
        error: message,
      })),
    }),
    addMemory: tool({
      description:
        "Save a memory to Supermemory. Currently unavailable because no Supermemory API key is configured.",
      inputSchema: z.object({
        memory: z.string().trim().min(1),
      }),
      needsApproval: requireApproval,
      execute: withToolLogging("addMemory", async () => ({
        success: false,
        error: message,
      })),
    }),
  } satisfies ToolSet;
}

function createSupermemoryConfig(settings: SupermemorySettings | undefined) {
  const containerTag =
    settings?.containerTag.trim() || defaultSupermemorySettings.containerTag;
  const baseUrl = settings?.baseUrl.trim();

  return {
    containerTags: [containerTag],
    ...(baseUrl ? { baseUrl } : {}),
  };
}

function getImageDimensions({
  provider,
  size,
  aspectRatio,
}: {
  provider: "openai" | "google";
  size?: "1024x1024" | "1536x1024" | "1024x1536" | "1792x1024" | "1024x1792";
  aspectRatio?: "1:1" | "2:3" | "3:2" | "3:4" | "4:3" | "4:5" | "5:4" | "9:16" | "16:9" | "21:9";
}) {
  if (provider === "google") {
    return {
      aspectRatio: aspectRatio ?? sizeToAspectRatio(size),
    };
  }

  return {
    size: size ?? aspectRatioToOpenAiSize(aspectRatio),
  };
}

function aspectRatioToOpenAiSize(
  aspectRatio?: "1:1" | "2:3" | "3:2" | "3:4" | "4:3" | "4:5" | "5:4" | "9:16" | "16:9" | "21:9",
) {
  switch (aspectRatio) {
    case "2:3":
    case "3:4":
    case "4:5":
    case "9:16":
      return "1024x1536" as const;
    case "3:2":
    case "4:3":
    case "5:4":
    case "16:9":
    case "21:9":
      return "1536x1024" as const;
    case "1:1":
    default:
      return "1024x1024" as const;
  }
}

function sizeToAspectRatio(
  size?: "1024x1024" | "1536x1024" | "1024x1536" | "1792x1024" | "1024x1792",
) {
  switch (size) {
    case "1536x1024":
    case "1792x1024":
      return "3:2" as const;
    case "1024x1536":
    case "1024x1792":
      return "2:3" as const;
    case "1024x1024":
    default:
      return "1:1" as const;
  }
}

function normalizeToolError(error: unknown) {
  const message = error instanceof Error ? error.message : "Tool execution failed.";
  return message.length > 300 ? `${message.slice(0, 300)}...` : message;
}

function formatImageWarning(warning: { type: string; details?: string; feature?: string }) {
  if (warning.type === "unsupported" && warning.feature) {
    return warning.details
      ? `${warning.feature}: ${warning.details}`
      : `Unsupported setting: ${warning.feature}`;
  }

  return warning.details ?? warning.type;
}

function resolveSupermemoryApiKey(memoryCredential?: MemoryCredential) {
  if (memoryCredential?.provider === "supermemory") {
    return memoryCredential.apiKey.trim();
  }

  return process.env.SUPERMEMORY_API_KEY?.trim();
}

type ExternalTool = Record<string, unknown> & {
  execute?: (...args: any[]) => unknown;
};

function withExternalToolLogging<T extends ExternalTool>(
  name: string,
  aiTool: T,
): T {
  const execute = aiTool.execute;

  if (!execute) {
    return aiTool;
  }

  return {
    ...aiTool,
    execute: async (...args: any[]) => {
      const input = args[0];
      const startedAt = Date.now();

      try {
        const output = await execute(...args);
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
    },
  } as T;
}

function compactText(value?: string) {
  if (!value?.trim()) {
    return null;
  }

  return value.trim().slice(0, 1200);
}

function getLocalMemoryEntries(
  memory: PersonalizationMemory | undefined,
  {
    query,
    kinds,
    includeArchived = false,
    limit = 20,
  }: {
    query?: string;
    kinds?: LocalMemoryEntryKind[];
    includeArchived?: boolean;
    limit?: number;
  },
) {
  if (!memory?.enabled || memory.provider !== "agent-chrome-mem") {
    return [];
  }

  const normalizedQuery = query?.trim().toLowerCase();
  const kindSet = kinds?.length ? new Set(kinds) : undefined;

  return memory.entries
    .filter((entry) => includeArchived || entry.status !== "archived")
    .filter((entry) => !kindSet || kindSet.has(entry.kind))
    .filter((entry) => {
      if (!normalizedQuery) {
        return true;
      }

      return [
        entry.kind,
        entry.text,
        entry.reason,
        ...(entry.tags ?? []),
      ].some((value) => value.toLowerCase().includes(normalizedQuery));
    })
    .sort((a, b) => {
      const aTime = a.lastUsedAt || a.updatedAt || a.createdAt;
      const bTime = b.lastUsedAt || b.updatedAt || b.createdAt;
      return bTime - aTime;
    })
    .slice(0, limit)
    .map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      text: entry.text,
      source: entry.source,
      status: entry.status,
      confidence: entry.confidence,
      tags: entry.tags,
      reason: entry.reason,
      updatedAt: entry.updatedAt,
      lastUsedAt: entry.lastUsedAt,
    })) satisfies Array<
      Pick<
        LocalMemoryEntry,
        | "id"
        | "kind"
        | "text"
        | "source"
        | "status"
        | "confidence"
        | "tags"
        | "reason"
        | "updatedAt"
        | "lastUsedAt"
      >
    >;
}

function memoryOperationOutput(operation: LocalMemoryOperation) {
  const parsedOperation = localMemoryOperationSchema.parse(operation);

  return {
    status: "approved",
    message:
      "The approved memory operation is ready for the extension to apply to local agent-chrome-mem storage.",
    operation: parsedOperation,
  };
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
