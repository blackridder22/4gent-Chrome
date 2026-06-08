import { z } from "zod";

export const memoryProviders = ["agent-chrome-mem", "supermemory"] as const;

export const memoryProviderSchema = z.enum(memoryProviders);

export const defaultSupermemorySettings = {
  containerTag: "agent-chrome-mem",
  baseUrl: "",
} as const;

export const supermemorySettingsSchema = z.object({
  containerTag: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .default(defaultSupermemorySettings.containerTag),
  baseUrl: z.string().trim().max(500).default(defaultSupermemorySettings.baseUrl),
});

export const localMemoryEntryKinds = [
  "profile",
  "preference",
  "fact",
  "instruction",
  "project",
] as const;
export const localMemoryEntrySources = ["user", "assistant"] as const;
export const localMemoryEntryStatuses = ["active", "archived"] as const;
export const localMemoryOperationTypes = [
  "create",
  "update",
  "delete",
  "merge",
  "archive",
] as const;

export const localMemoryEntrySchema = z.object({
  id: z.string().trim().min(1),
  kind: z.enum(localMemoryEntryKinds).default("fact"),
  text: z.string().trim().min(1).max(1000),
  source: z.enum(localMemoryEntrySources).default("user"),
  status: z.enum(localMemoryEntryStatuses).default("active"),
  confidence: z.number().min(0).max(1).default(0.8),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  reason: z.string().trim().max(500).default(""),
  createdAt: z.number().int().nonnegative().default(0),
  updatedAt: z.number().int().nonnegative().default(0),
  lastUsedAt: z.number().int().nonnegative().default(0),
  sourceMessageId: z.string().trim().optional(),
});

export const localMemoryOperationSchema = z.object({
  type: z.enum(localMemoryOperationTypes),
  id: z.string().trim().min(1).optional(),
  ids: z.array(z.string().trim().min(1)).max(10).optional(),
  kind: z.enum(localMemoryEntryKinds).optional(),
  text: z.string().trim().min(1).max(1000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  confidence: z.number().min(0).max(1).optional(),
  reason: z.string().trim().min(1).max(500),
});

export const personalizationMemorySchema = z.object({
  enabled: z.boolean().default(false),
  provider: memoryProviderSchema.default("agent-chrome-mem"),
  profile: z.string().trim().max(4000).default(""),
  preferences: z.array(z.string().trim().min(1).max(500)).max(50).default([]),
  facts: z.array(z.string().trim().min(1).max(500)).max(50).default([]),
  entries: z.array(localMemoryEntrySchema).max(100).default([]),
  supermemory: supermemorySettingsSchema.default(defaultSupermemorySettings),
  updatedAt: z.number().int().nonnegative().default(0),
});

export const memorySettingsSchema = personalizationMemorySchema;

export const supermemoryCredentialSchema = z.object({
  provider: z.literal("supermemory"),
  apiKey: z.string().trim().min(1),
  source: z.literal("chrome-storage"),
});

export const memoryCredentialSchema = supermemoryCredentialSchema;

export type MemoryProvider = z.infer<typeof memoryProviderSchema>;
export type LocalMemoryEntryKind = (typeof localMemoryEntryKinds)[number];
export type LocalMemoryEntrySource = (typeof localMemoryEntrySources)[number];
export type LocalMemoryEntryStatus = (typeof localMemoryEntryStatuses)[number];
export type LocalMemoryOperationType = (typeof localMemoryOperationTypes)[number];
export type LocalMemoryEntry = z.infer<typeof localMemoryEntrySchema>;
export type LocalMemoryOperation = z.infer<typeof localMemoryOperationSchema>;
export type SupermemorySettings = z.infer<typeof supermemorySettingsSchema>;
export type MemoryCredential = z.infer<typeof memoryCredentialSchema>;
export type PersonalizationMemory = z.infer<typeof personalizationMemorySchema>;
export type MemorySettings = z.infer<typeof memorySettingsSchema>;

export const defaultMemorySettings: PersonalizationMemory = {
  enabled: false,
  provider: "agent-chrome-mem",
  profile: "",
  preferences: [],
  facts: [],
  entries: [],
  supermemory: defaultSupermemorySettings,
  updatedAt: 0,
};

export function hasUsableMemory(memory?: PersonalizationMemory) {
  if (!memory?.enabled) {
    return false;
  }

  if (memory.provider === "supermemory") {
    return true;
  }

  return Boolean(
      memory.profile.trim() ||
      memory.preferences.length > 0 ||
      memory.facts.length > 0 ||
      memory.entries.some((entry) => entry.status !== "archived"),
  );
}
