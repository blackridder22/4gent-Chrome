import { z } from "zod";

export const personalizationMemorySchema = z.object({
  enabled: z.boolean(),
  profile: z.string().trim().max(4000),
  preferences: z.array(z.string().trim().min(1).max(500)).max(50),
  facts: z.array(z.string().trim().min(1).max(500)).max(50),
  updatedAt: z.number().int().nonnegative(),
});

export const memorySettingsSchema = personalizationMemorySchema;

export type PersonalizationMemory = z.infer<typeof personalizationMemorySchema>;
export type MemorySettings = z.infer<typeof memorySettingsSchema>;

export const defaultMemorySettings: PersonalizationMemory = {
  enabled: false,
  profile: "",
  preferences: [],
  facts: [],
  updatedAt: 0,
};

export function hasUsableMemory(memory?: PersonalizationMemory) {
  return Boolean(
    memory?.enabled &&
      (memory.profile.trim() || memory.preferences.length > 0 || memory.facts.length > 0),
  );
}
