import {
  agentToolMetadata,
  chromeToolCommand,
  defaultActiveTools,
  defaultChromeToolSettings,
  defaultSupermemoryActiveTools,
  defaultToolSettings,
  getEnabledChromeAgentTools,
  type AgentToolName,
  type ChromeToolSettings,
  type MemoryProvider,
  type ModelId,
  type ToolMode,
  type WebToolSettings,
  toolSettingsSchema,
  type ToolSettings,
} from "@agent-chrome/shared";
import {
  getMigratedStorageValue,
  legacyStorageKey,
  storageKey,
} from "@/lib/storage-keys";

export const TOOL_SETTINGS_STORAGE_KEY = storageKey("tool-settings:v1");
export const LEGACY_TOOL_SETTINGS_STORAGE_KEY =
  legacyStorageKey("tool-settings:v1");

export async function getToolSettings(): Promise<ToolSettings> {
  const stored = await getMigratedStorageValue<unknown>(
    TOOL_SETTINGS_STORAGE_KEY,
    LEGACY_TOOL_SETTINGS_STORAGE_KEY,
  );
  const parsed = toolSettingsSchema.safeParse(stored.value);
  return parsed.success ? parsed.data : defaultToolSettings;
}

export async function saveToolSettings(settings: ToolSettings) {
  const parsed = toolSettingsSchema.parse(settings);
  await chrome.storage.local.set({ [TOOL_SETTINGS_STORAGE_KEY]: parsed });
  return parsed;
}

export function getActiveToolsForRequest({
  inputText,
  modelId,
  toolMode,
  chromeToolSettings = defaultChromeToolSettings,
  webToolSettings = defaultToolSettings.webTools,
  memoryProvider = "agent-chrome-mem",
}: {
  inputText: string;
  modelId: ModelId;
  toolMode: ToolMode;
  chromeToolSettings?: ChromeToolSettings;
  webToolSettings?: WebToolSettings;
  memoryProvider?: MemoryProvider;
}): AgentToolName[] {
  const slashTools = getSlashToolNames(inputText, memoryProvider);
  const chromeRequested = isChromeToolRequest(inputText);
  const imageRequested = mentionsImageGeneration(inputText);
  const chromeTools = getEnabledChromeAgentTools(chromeToolSettings);
  const webTools: AgentToolName[] = webToolSettings.enabled
    ? ["webSearch", "webExtract"]
    : [];
  const defaultTools =
    memoryProvider === "supermemory"
      ? [
          ...defaultActiveTools.filter((tool) => !isLocalMemoryTool(tool)),
          ...defaultSupermemoryActiveTools,
        ]
      : defaultActiveTools;

  if (toolMode === "off") {
    return [];
  }

  if (toolMode === "slash-only") {
    return Array.from(
      new Set([
        ...slashTools,
        ...(chromeRequested && chromeTools.length > 0 ? ["loadSkill" as const] : []),
        ...(chromeRequested ? chromeTools : []),
      ]),
    );
  }

  return Array.from(
    new Set(
      slashTools.length
        ? [...defaultTools, ...webTools, ...slashTools, ...chromeTools]
        : [
            ...defaultTools,
            ...webTools,
            ...(imageRequested ? (["createImage"] as const) : []),
            ...chromeTools,
          ],
    ),
  );
}

export function isChromeToolRequest(inputText: string) {
  return getSlashCommand(inputText) === chromeToolCommand;
}

export function mentionsChromeControl(inputText: string) {
  if (isChromeToolRequest(inputText)) {
    return true;
  }

  return /\b(chrome tools?|browser control|control (my|the) browser|devtools|click|fill|navigate|screenshot|inspect (this|the|current) page|console errors?|open (a|the|this)?\s*(tab|url|page))\b/i.test(
    inputText,
  );
}

export function mentionsImageGeneration(inputText: string) {
  return /(^|\s)\/image\b|\b(create|generate|make|draw|render)\s+(an?\s+)?(image|picture|illustration|poster|logo|icon|wallpaper|visual)\b/i.test(
    inputText,
  );
}

function getSlashToolNames(
  inputText: string,
  memoryProvider: MemoryProvider,
): AgentToolName[] {
  const command = getSlashCommand(inputText);
  if (!command || command === chromeToolCommand) {
    return [];
  }

  if (memoryProvider === "supermemory") {
    if (command === "/memory") {
      return ["searchMemories", "getProfile"];
    }

    if (command === "/remember") {
      return ["addMemory"];
    }
  }

  const tool = agentToolMetadata.find(
    (tool) => "command" in tool && tool.command === command,
  )?.name;
  return tool ? [tool] : [];
}

function isLocalMemoryTool(tool: AgentToolName) {
  return (
    tool === "readMemory" ||
    tool === "createMemory" ||
    tool === "updateMemory" ||
    tool === "deleteMemory" ||
    tool === "mergeMemories"
  );
}

function getSlashCommand(inputText: string) {
  const trimmed = inputText.trimStart();
  if (!trimmed.startsWith("/")) {
    return undefined;
  }

  return trimmed.split(/\s+/, 1)[0] as `/${string}`;
}
