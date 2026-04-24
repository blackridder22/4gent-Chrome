import { z } from "zod";

export const tabContextSchema = z.object({
  id: z.number().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  favIconUrl: z.string().optional(),
});

export const browserContextSchema = z.object({
  tab: tabContextSchema.optional(),
  selection: z
    .object({
      text: z.string().min(1),
      sourceUrl: z.string().optional(),
    })
    .optional(),
  pageExcerpt: z
    .object({
      text: z.string().min(1),
      strategy: z.enum(["selection", "readability-lite", "visible-text"]),
      truncated: z.boolean(),
    })
    .optional(),
});

export type TabContext = z.infer<typeof tabContextSchema>;
export type BrowserContextPayload = z.infer<typeof browserContextSchema>;

export const CONTEXT_LIMITS = {
  selectionChars: 6000,
  pageExcerptChars: 8000,
} as const;

export function truncateText(text: string, maxChars: number) {
  const normalized = text.replace(/\s+/g, " ").trim();

  if (normalized.length <= maxChars) {
    return { text: normalized, truncated: false };
  }

  return {
    text: normalized.slice(0, maxChars).trimEnd(),
    truncated: true,
  };
}

export function hasUsableContext(context?: BrowserContextPayload) {
  return Boolean(
    context?.tab?.url ||
      context?.tab?.title ||
      context?.selection?.text ||
      context?.pageExcerpt?.text,
  );
}
