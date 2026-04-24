import { z } from "zod";

export const quickActions = [
  {
    id: "summarize-text",
    label: "Summarize text",
    prompt:
      "Summarize the selected text or current page context. Focus on the key claims, useful details, and next actions.",
    requiresContext: true,
  },
  {
    id: "help-me-write",
    label: "Help me write",
    prompt:
      "Help me draft or improve writing based on my request and any selected context.",
    requiresContext: false,
  },
  {
    id: "make-a-plan",
    label: "Make a plan",
    prompt:
      "Create a practical, step-by-step plan. Keep it specific and decision-oriented.",
    requiresContext: false,
  },
  {
    id: "analyze-page",
    label: "Analyze page",
    prompt:
      "Analyze the current page context. Identify the important points, risks, and useful takeaways.",
    requiresContext: true,
  },
] as const;

export const quickActionIdSchema = z.enum(
  quickActions.map((action) => action.id) as [
    (typeof quickActions)[number]["id"],
    ...(typeof quickActions)[number]["id"][],
  ],
);

export type QuickActionId = (typeof quickActions)[number]["id"];

export function getQuickAction(id?: QuickActionId) {
  return quickActions.find((action) => action.id === id);
}
