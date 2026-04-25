import {
  agentToolMetadata,
  defaultActiveTools,
  defaultToolSettings,
  isOllamaModelId,
  type AgentToolName,
  type ModelId,
  type ToolMode,
  toolSettingsSchema,
  type ToolSettings,
} from "@4gent/shared";

export const TOOL_SETTINGS_STORAGE_KEY = "4gent:tool-settings:v1";

export async function getToolSettings(): Promise<ToolSettings> {
  const stored = await chrome.storage.local.get(TOOL_SETTINGS_STORAGE_KEY);
  const parsed = toolSettingsSchema.safeParse(stored[TOOL_SETTINGS_STORAGE_KEY]);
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
}: {
  inputText: string;
  modelId: ModelId;
  toolMode: ToolMode;
}): AgentToolName[] {
  const slashTool = getSlashToolName(inputText);

  if (toolMode === "off") {
    return [];
  }

  if (toolMode === "slash-only") {
    return slashTool ? [slashTool] : [];
  }

  if (isOllamaModelId(modelId)) {
    return slashTool ? [slashTool] : [];
  }

  return slashTool
    ? Array.from(new Set([...defaultActiveTools, slashTool]))
    : defaultActiveTools;
}

function getSlashToolName(inputText: string): AgentToolName | undefined {
  const trimmed = inputText.trimStart();

  if (!trimmed.startsWith("/")) {
    return undefined;
  }

  const command = trimmed.split(/\s+/, 1)[0];
  return agentToolMetadata.find((tool) => tool.command === command)?.name;
}
