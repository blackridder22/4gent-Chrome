import { z } from "zod";

export const baseAgentToolNames = [
  "loadSkill",
  "getCurrentBrowserContext",
  "summarizeCurrentPageContext",
  "searchOpenTabs",
  "webSearch",
  "webExtract",
  "readMemory",
  "createMemory",
  "updateMemory",
  "deleteMemory",
  "mergeMemories",
  "createImage",
  "createVideo",
  "openUrlOrNavigate",
  "copyToClipboard",
] as const;

export const supermemoryAgentToolNames = [
  "searchMemories",
  "addMemory",
  "getProfile",
] as const;

export const chromeAgentToolNames = [
  "take_snapshot",
  "openAndSnapshot",
  "clickAndSnapshot",
  "fillAndSnapshot",
  "click",
  "click_at",
  "drag",
  "fill",
  "fill_form",
  "handle_dialog",
  "hover",
  "press_key",
  "type_text",
  "upload_file",
  "close_page",
  "list_pages",
  "navigate_page",
  "new_page",
  "select_page",
  "wait_for",
] as const;

export const agentToolNames = [
  ...baseAgentToolNames,
  ...supermemoryAgentToolNames,
  ...chromeAgentToolNames,
] as const;

export type BaseAgentToolName = (typeof baseAgentToolNames)[number];
export type SupermemoryAgentToolName = (typeof supermemoryAgentToolNames)[number];
export type ChromeAgentToolName = (typeof chromeAgentToolNames)[number];
export type AgentToolName = (typeof agentToolNames)[number];

export const webSearchProviders = ["tavily", "exa", "firecrawl"] as const;
export const webExtractProviders = ["firecrawl", "tavily", "crawl4ai"] as const;
export const webCredentialProviders = ["exa", "firecrawl", "tavily"] as const;

export type WebSearchProvider = (typeof webSearchProviders)[number];
export type WebExtractProvider = (typeof webExtractProviders)[number];
export type WebCredentialProvider = (typeof webCredentialProviders)[number];

export const chromeToolCategories = [
  "navigation",
  "input",
  "debugging",
  "network",
  "emulation",
  "performance",
  "memory",
  "extensions",
] as const;

export type ChromeToolCategory = (typeof chromeToolCategories)[number];

export const chromeToolApprovalModes = ["automatic", "approval-required"] as const;

export type ChromeToolApprovalMode = (typeof chromeToolApprovalModes)[number];

export const agentToolMetadata = [
  {
    name: "loadSkill",
    label: "Load skill",
    description: "Load specialized workflow instructions before complex agent work.",
  },
  {
    name: "getCurrentBrowserContext",
    label: "Current context",
    description: "Read the current tab, selection, page excerpt, and available tab metadata.",
    command: "/context",
  },
  {
    name: "summarizeCurrentPageContext",
    label: "Summarize page",
    description: "Compact the provided page context before answering.",
    command: "/page",
  },
  {
    name: "searchOpenTabs",
    label: "Search tabs",
    description: "Search open tabs by title or URL.",
    command: "/tabs",
  },
  {
    name: "webSearch",
    label: "Web search",
    description: "Search the web through the configured provider fallback chain.",
    command: "/search",
  },
  {
    name: "webExtract",
    label: "Extract URL",
    description: "Extract clean markdown from a URL through Firecrawl, Tavily, or Crawl4AI.",
    command: "/extract",
  },
  {
    name: "readMemory",
    label: "Read memory",
    description: "Search or read enabled personalization memory for this request.",
    command: "/memory",
  },
  {
    name: "createMemory",
    label: "Remember",
    description: "Create an approval-gated local memory record.",
    command: "/remember",
  },
  {
    name: "updateMemory",
    label: "Edit memory",
    description: "Update a specific local memory record by ID after approval.",
  },
  {
    name: "deleteMemory",
    label: "Delete memory",
    description: "Delete a specific local memory record by ID after approval.",
  },
  {
    name: "mergeMemories",
    label: "Merge memory",
    description: "Merge duplicate or conflicting local memory records after approval.",
  },
  {
    name: "createImage",
    label: "Create image",
    description: "Request an approval-gated image generation task.",
    command: "/image",
  },
  {
    name: "createVideo",
    label: "Create video",
    description: "Request an approval-gated video generation task.",
    command: "/video",
  },
  {
    name: "openUrlOrNavigate",
    label: "Open URL",
    description: "Request approval to open or navigate to a URL.",
    command: "/open",
  },
  {
    name: "copyToClipboard",
    label: "Copy text",
    description: "Request approval to copy text to the clipboard.",
    command: "/copy",
  },
] as const satisfies Array<{
  name: BaseAgentToolName;
  label: string;
  description: string;
  command?: `/${string}`;
}>;

export const chromeAgentToolMetadata = [
  {
    name: "take_snapshot",
    label: "Snapshot page",
    category: "debugging",
    description: "Inspect the current page and return element UIDs plus a snapshot ID for browser actions.",
  },
  {
    name: "openAndSnapshot",
    label: "Open + snapshot",
    category: "navigation",
    description: "Open or navigate to a URL and immediately return a fresh page snapshot.",
  },
  {
    name: "clickAndSnapshot",
    label: "Click + snapshot",
    category: "input",
    description: "Click an element by UID and snapshot ID, then immediately return a fresh page snapshot.",
  },
  {
    name: "fillAndSnapshot",
    label: "Fill + snapshot",
    category: "input",
    description: "Fill an element by UID and snapshot ID, then immediately return a fresh page snapshot.",
  },
  {
    name: "click",
    label: "Click element",
    category: "input",
    description: "Click an element by UID and snapshot ID from the latest page snapshot.",
  },
  {
    name: "click_at",
    label: "Click point",
    category: "input",
    description: "Click viewport coordinates in the selected tab.",
  },
  {
    name: "drag",
    label: "Drag element",
    category: "input",
    description: "Drag one snapshotted element onto another using the latest snapshot ID.",
  },
  {
    name: "fill",
    label: "Fill field",
    category: "input",
    description: "Fill an input, textarea, select, or editable element by UID and snapshot ID.",
  },
  {
    name: "fill_form",
    label: "Fill form",
    category: "input",
    description: "Fill multiple form elements by UID and snapshot ID.",
  },
  {
    name: "handle_dialog",
    label: "Handle dialog",
    category: "input",
    description: "Accept or dismiss a JavaScript dialog.",
  },
  {
    name: "hover",
    label: "Hover element",
    category: "input",
    description: "Hover an element by UID and snapshot ID from the latest page snapshot.",
  },
  {
    name: "press_key",
    label: "Press key",
    category: "input",
    description: "Press a key or key combination in the selected tab.",
  },
  {
    name: "type_text",
    label: "Type text",
    category: "input",
    description: "Type text into the currently focused element.",
  },
  {
    name: "upload_file",
    label: "Upload file",
    category: "input",
    description: "Upload a user-selected file through a file input.",
  },
  {
    name: "close_page",
    label: "Close tab",
    category: "navigation",
    description: "Close a browser tab by page ID.",
  },
  {
    name: "list_pages",
    label: "List tabs",
    category: "navigation",
    description: "List open browser tabs available to Agent Chrome.",
  },
  {
    name: "navigate_page",
    label: "Navigate page",
    category: "navigation",
    description: "Navigate, reload, or move browser history in the selected tab.",
  },
  {
    name: "new_page",
    label: "New tab",
    category: "navigation",
    description: "Open a new browser tab.",
  },
  {
    name: "select_page",
    label: "Select tab",
    category: "navigation",
    description: "Select a tab as the target for future Chrome tools.",
  },
  {
    name: "wait_for",
    label: "Wait for text",
    category: "navigation",
    description: "Wait briefly for exact visible text after a known action.",
  },
] as const satisfies Array<{
  name: ChromeAgentToolName;
  label: string;
  category: ChromeToolCategory;
  description: string;
}>;

export const supermemoryAgentToolMetadata = [
  {
    name: "searchMemories",
    label: "Search memory",
    description: "Search Supermemory for relevant long-term memory.",
  },
  {
    name: "addMemory",
    label: "Save memory",
    description: "Save a short long-term memory to Supermemory.",
  },
  {
    name: "getProfile",
    label: "Memory profile",
    description: "Read the Supermemory profile for this memory container.",
  },
] as const satisfies Array<{
  name: SupermemoryAgentToolName;
  label: string;
  description: string;
}>;

export const agentToolNameSchema = z.enum(agentToolNames);

export const toolModes = ["auto", "slash-only", "off"] as const;

export type ToolMode = (typeof toolModes)[number];

export const toolModeSchema = z.enum(toolModes);

export const toolPolicySchema = z.object({
  requireApprovalForActions: z.boolean().default(true),
  chromeToolApprovalMode: z.enum(chromeToolApprovalModes).default("approval-required"),
});

export const chromeToolCommand = "/chrome" as const;

export const defaultWebToolSettings = {
  enabled: true,
  defaultSearchProvider: "tavily",
  defaultExtractProvider: "firecrawl",
  crawl4aiBaseUrl: "http://localhost:11235",
} satisfies WebToolSettings;

export const webToolSettingsSchema = z
  .object({
    enabled: z.boolean().default(true),
    defaultSearchProvider: z.enum(webSearchProviders).default("tavily"),
    defaultExtractProvider: z.enum(webExtractProviders).default("firecrawl"),
    crawl4aiBaseUrl: z.string().trim().default("http://localhost:11235"),
  })
  .default(defaultWebToolSettings);

export const webToolCredentialSchema = z.object({
  provider: z.enum(webCredentialProviders),
  apiKey: z.string().trim().min(1),
  source: z.literal("chrome-storage"),
});

export type WebToolCredential = z.infer<typeof webToolCredentialSchema>;
export type WebToolApiKeys = Partial<Record<WebCredentialProvider, string>>;

export type WebToolSettings = {
  enabled: boolean;
  defaultSearchProvider: WebSearchProvider;
  defaultExtractProvider: WebExtractProvider;
  crawl4aiBaseUrl: string;
};

export const mcpPluginTransports = ["stdio", "streamable-http"] as const;

export type McpPluginTransport = (typeof mcpPluginTransports)[number];

export type McpPluginConfig = {
  id: string;
  name: string;
  enabled: boolean;
  transport: McpPluginTransport;
  command?: string;
  args: string[];
  cwd?: string;
  url?: string;
  headers: Record<string, string>;
  env: Record<string, string>;
  bearerTokenEnv?: string;
};

export type McpPluginSettings = {
  enabled: boolean;
  plugins: McpPluginConfig[];
};

export const defaultMcpPluginSettings = {
  enabled: false,
  plugins: [],
} satisfies McpPluginSettings;

export const mcpPluginConfigSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  enabled: z.boolean().default(true),
  transport: z.enum(mcpPluginTransports).default("streamable-http"),
  command: z.string().trim().optional(),
  args: z.array(z.string()).default([]),
  cwd: z.string().trim().optional(),
  url: z.string().trim().optional(),
  headers: z.record(z.string(), z.string()).default({}),
  env: z.record(z.string(), z.string()).default({}),
  bearerTokenEnv: z.string().trim().optional(),
});

export const mcpPluginSettingsSchema = z
  .object({
    enabled: z.boolean().default(false),
    plugins: z.array(mcpPluginConfigSchema).default([]),
  })
  .default(defaultMcpPluginSettings);

const defaultChromeToolCategories = {
  navigation: true,
  input: true,
  debugging: true,
  network: false,
  emulation: false,
  performance: false,
  memory: false,
  extensions: false,
} satisfies Record<ChromeToolCategory, boolean>;

export const defaultChromeToolSettings = {
  enabled: false,
  approvalMode: "approval-required",
  followAgentTab: true,
  categories: defaultChromeToolCategories,
} satisfies ChromeToolSettings;

const chromeToolCategorySettingsSchema = z
  .object({
    navigation: z.boolean().default(true),
    input: z.boolean().default(true),
    debugging: z.boolean().default(true),
    network: z.boolean().default(false),
    emulation: z.boolean().default(false),
    performance: z.boolean().default(false),
    memory: z.boolean().default(false),
    extensions: z.boolean().default(false),
  })
  .default(defaultChromeToolCategories);

export const chromeToolSettingsSchema = z
  .object({
    enabled: z.boolean().default(false),
    approvalMode: z.enum(chromeToolApprovalModes).default("approval-required"),
    followAgentTab: z.boolean().default(true),
    categories: chromeToolCategorySettingsSchema,
  })
  .default(defaultChromeToolSettings);

const currentToolSettingsSchema = z.object({
  mode: toolModeSchema.default("auto"),
  requireApprovalForActions: z.boolean().default(true),
  chromeTools: chromeToolSettingsSchema.optional(),
  webTools: webToolSettingsSchema.optional(),
  mcpPlugins: mcpPluginSettingsSchema.optional(),
});

const legacyToolSettingsSchema = z.object({
  enabled: z.boolean(),
});

export const toolSettingsSchema = z
  .union([currentToolSettingsSchema, legacyToolSettingsSchema])
  .transform((settings): ToolSettings => {
    if ("enabled" in settings) {
      return {
        mode: settings.enabled ? "auto" : "off",
        requireApprovalForActions: true,
        chromeTools: defaultChromeToolSettings,
        webTools: defaultWebToolSettings,
        mcpPlugins: defaultMcpPluginSettings,
      };
    }

    return {
      mode: settings.mode,
      requireApprovalForActions: true,
      chromeTools: settings.chromeTools ?? defaultChromeToolSettings,
      webTools: settings.webTools ?? defaultWebToolSettings,
      mcpPlugins: settings.mcpPlugins ?? defaultMcpPluginSettings,
    };
  });

export type ToolPolicy = z.infer<typeof toolPolicySchema>;
export type ToolSettings = {
  mode: ToolMode;
  requireApprovalForActions: boolean;
  chromeTools: ChromeToolSettings;
  webTools: WebToolSettings;
  mcpPlugins: McpPluginSettings;
};

export type ChromeToolSettings = {
  enabled: boolean;
  approvalMode: ChromeToolApprovalMode;
  followAgentTab: boolean;
  categories: Record<ChromeToolCategory, boolean>;
};

export const defaultToolSettings: ToolSettings = {
  mode: "auto",
  requireApprovalForActions: true,
  chromeTools: defaultChromeToolSettings,
  webTools: defaultWebToolSettings,
  mcpPlugins: defaultMcpPluginSettings,
};

export const defaultActiveTools: AgentToolName[] = [
  "loadSkill",
  "getCurrentBrowserContext",
  "summarizeCurrentPageContext",
  "searchOpenTabs",
  "readMemory",
  "createMemory",
  "updateMemory",
  "deleteMemory",
  "mergeMemories",
];

export const defaultSupermemoryActiveTools: AgentToolName[] = [
  "searchMemories",
  "addMemory",
  "getProfile",
];

export const defaultToolPolicy: ToolPolicy = {
  requireApprovalForActions: true,
  chromeToolApprovalMode: "approval-required",
};

export function isChromeAgentToolName(name: string): name is ChromeAgentToolName {
  return (chromeAgentToolNames as readonly string[]).includes(name);
}

export function isSupermemoryAgentToolName(
  name: string,
): name is SupermemoryAgentToolName {
  return (supermemoryAgentToolNames as readonly string[]).includes(name);
}

export function getEnabledChromeAgentTools(
  settings: ChromeToolSettings,
): ChromeAgentToolName[] {
  if (!settings.enabled) {
    return [];
  }

  return chromeAgentToolMetadata
    .filter((tool) => settings.categories[tool.category])
    .map((tool) => tool.name);
}
