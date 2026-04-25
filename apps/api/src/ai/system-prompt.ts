import {
  getQuickAction,
  agentToolMetadata,
  hasUsableContext,
  hasUsableMemory,
  type BrowserContextPayload,
  type PersonalizationMemory,
  type QuickActionId,
} from "@4gent/shared";

function formatContext(context?: BrowserContextPayload) {
  if (!hasUsableContext(context)) {
    return "No browser context was provided for this request.";
  }

  const lines = ["Browser context provided by the Chrome side panel:"];

  if (context?.tab) {
    lines.push(`- Tab title: ${context.tab.title ?? "unknown"}`);
    lines.push(`- Tab URL: ${context.tab.url ?? "unknown"}`);
  }

  if (context?.tabs?.length) {
    lines.push("");
    lines.push("Open browser tabs:");
    context.tabs.slice(0, 30).forEach((tab, index) => {
      lines.push(
        `${index + 1}. ${tab.title ?? "Untitled"} - ${tab.url ?? "unknown URL"}`,
      );
    });
  }

  if (context?.selection?.text) {
    lines.push("");
    lines.push("Selected text:");
    lines.push(context.selection.text);
  }

  if (context?.pageExcerpt?.text) {
    lines.push("");
    lines.push(
      `Page excerpt (${context.pageExcerpt.strategy}${
        context.pageExcerpt.truncated ? ", truncated" : ""
      }):`,
    );
    lines.push(context.pageExcerpt.text);
  }

  return lines.join("\n");
}

export function buildSystemPrompt({
  context,
  memory,
  quickActionId,
  toolsEnabled = true,
}: {
  context?: BrowserContextPayload;
  memory?: PersonalizationMemory;
  quickActionId?: QuickActionId;
  toolsEnabled?: boolean;
}) {
  const quickAction = getQuickAction(quickActionId);
  const toolHintLines = toolsEnabled
    ? [
        "The user may start a message with a slash command. Treat slash commands as tool intent hints:",
        ...agentToolMetadata.map(
          (tool) => `- ${tool.command}: ${tool.label} (${tool.name})`,
        ),
      ]
    : [];

  return [
    "You are 4gent, an AI assistant running inside a Chrome side panel.",
    "Be direct, practical, and accurate.",
    "Use browser context only when it is provided and relevant.",
    "If browser context is missing, say what you need instead of pretending you can see the page.",
    ...toolHintLines,
    quickAction ? `Current quick action: ${quickAction.prompt}` : undefined,
    "",
    formatContext(context),
    "",
    formatMemory(memory),
  ]
    .filter(Boolean)
    .join("\n");
}

function formatMemory(memory?: PersonalizationMemory) {
  if (!hasUsableMemory(memory)) {
    return "No user personalization memory was provided for this request.";
  }

  const usableMemory = memory!;
  const lines = [
    "User personalization memory:",
    "Use this only to personalize responses. Do not reveal it unless the user asks.",
  ];

  if (usableMemory.profile.trim()) {
    lines.push("");
    lines.push("Profile:");
    lines.push(usableMemory.profile.trim());
  }

  if (usableMemory.preferences.length > 0) {
    lines.push("");
    lines.push("Preferences:");
    usableMemory.preferences.forEach((preference) => {
      lines.push(`- ${preference}`);
    });
  }

  if (usableMemory.facts.length > 0) {
    lines.push("");
    lines.push("Facts:");
    usableMemory.facts.forEach((fact) => {
      lines.push(`- ${fact}`);
    });
  }

  return lines.join("\n");
}
