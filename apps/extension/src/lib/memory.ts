import {
  defaultMemorySettings,
  memorySettingsSchema,
  type PersonalizationMemory,
} from "@4gent/shared";

export const MEMORY_STORAGE_KEY = "4gent:memory:v1";

export async function getMemorySettings(): Promise<PersonalizationMemory> {
  const stored = await chrome.storage.local.get(MEMORY_STORAGE_KEY);
  const parsed = memorySettingsSchema.safeParse(stored[MEMORY_STORAGE_KEY]);
  return parsed.success ? parsed.data : defaultMemorySettings;
}

export async function saveMemorySettings(memory: PersonalizationMemory) {
  const nextMemory = {
    ...memory,
    profile: memory.profile.trim(),
    preferences: cleanList(memory.preferences),
    facts: cleanList(memory.facts),
    updatedAt: Date.now(),
  };

  await chrome.storage.local.set({ [MEMORY_STORAGE_KEY]: nextMemory });
  return nextMemory;
}

export async function clearMemorySettings() {
  await chrome.storage.local.set({ [MEMORY_STORAGE_KEY]: defaultMemorySettings });
  return defaultMemorySettings;
}

export async function applyMemoryProposal(
  currentMemory: PersonalizationMemory | undefined,
  proposal: {
    profile?: string;
    preferences?: string[];
    facts?: string[];
  },
) {
  const baseMemory = currentMemory ?? (await getMemorySettings());
  const nextMemory: PersonalizationMemory = {
    ...baseMemory,
    enabled: true,
    profile: proposal.profile?.trim() || baseMemory.profile,
    preferences: cleanList([
      ...baseMemory.preferences,
      ...(proposal.preferences ?? []),
    ]),
    facts: cleanList([...baseMemory.facts, ...(proposal.facts ?? [])]),
    updatedAt: Date.now(),
  };

  await chrome.storage.local.set({ [MEMORY_STORAGE_KEY]: nextMemory });
  return nextMemory;
}

export function normalizeMemoryList(value: string) {
  return cleanList(value.split("\n"));
}

export function compactMemoryForRequest(
  memory: PersonalizationMemory,
): PersonalizationMemory {
  return {
    ...memory,
    profile: memory.profile.trim().slice(0, 1500),
    preferences: memory.preferences
      .map((item) => item.trim().slice(0, 300))
      .filter(Boolean)
      .slice(0, 20),
    facts: memory.facts
      .map((item) => item.trim().slice(0, 300))
      .filter(Boolean)
      .slice(0, 20),
  };
}

function cleanList(values: string[]) {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean)),
  ).slice(0, 50);
}
