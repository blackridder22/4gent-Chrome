import {
  getQuickAction,
  hasUsableContext,
  type BrowserContextPayload,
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
  quickActionId,
}: {
  context?: BrowserContextPayload;
  quickActionId?: QuickActionId;
}) {
  const quickAction = getQuickAction(quickActionId);

  return [
    "You are 4gent, an AI assistant running inside a Chrome side panel.",
    "Be direct, practical, and accurate.",
    "Use browser context only when it is provided and relevant.",
    "If browser context is missing, say what you need instead of pretending you can see the page.",
    quickAction ? `Current quick action: ${quickAction.prompt}` : undefined,
    "",
    formatContext(context),
  ]
    .filter(Boolean)
    .join("\n");
}
