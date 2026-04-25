import { z } from "zod";

export const agentToolNames = [
  "getCurrentBrowserContext",
  "summarizeCurrentPageContext",
  "searchOpenTabs",
  "readMemory",
  "proposeMemoryUpdate",
  "createImage",
  "createVideo",
  "openUrlOrNavigate",
  "copyToClipboard",
] as const;

export const agentToolMetadata = [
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
    name: "readMemory",
    label: "Read memory",
    description: "Read enabled personalization memory for this request.",
    command: "/memory",
  },
  {
    name: "proposeMemoryUpdate",
    label: "Update memory",
    description: "Propose a memory update and request approval before applying it.",
    command: "/remember",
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
  name: AgentToolName;
  label: string;
  description: string;
  command: `/${string}`;
}>;

export const agentToolNameSchema = z.enum(agentToolNames);

export const toolPolicySchema = z.object({
  requireApprovalForActions: z.boolean().default(true),
});

export const toolModes = ["auto", "slash-only", "off"] as const;

export type ToolMode = (typeof toolModes)[number];

export const toolModeSchema = z.enum(toolModes);

const currentToolSettingsSchema = z.object({
  mode: toolModeSchema.default("auto"),
  requireApprovalForActions: z.boolean().default(true),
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
      };
    }

    return {
      mode: settings.mode,
      requireApprovalForActions: true,
    };
  });

export type AgentToolName = (typeof agentToolNames)[number];
export type ToolPolicy = z.infer<typeof toolPolicySchema>;
export type ToolSettings = {
  mode: ToolMode;
  requireApprovalForActions: boolean;
};

export const defaultToolSettings: ToolSettings = {
  mode: "auto",
  requireApprovalForActions: true,
};

export const defaultActiveTools: AgentToolName[] = [
  "getCurrentBrowserContext",
  "summarizeCurrentPageContext",
  "searchOpenTabs",
  "readMemory",
  "proposeMemoryUpdate",
];

export const defaultToolPolicy: ToolPolicy = {
  requireApprovalForActions: true,
};
