import {
  defaultMemorySettings,
  defaultSupermemorySettings,
  localMemoryEntryKinds,
  localMemoryEntryStatuses,
  localMemoryOperationSchema,
  memorySettingsSchema,
  type LocalMemoryEntry,
  type LocalMemoryEntryKind,
  type LocalMemoryEntrySource,
  type LocalMemoryOperation,
  type MemoryCredential,
  type PersonalizationMemory,
  type SupermemorySettings,
} from "@agent-chrome/shared";
import {
  getMigratedStorageValue,
  legacyStorageKey,
  storageKey,
} from "@/lib/storage-keys";

export const MEMORY_STORAGE_KEY = storageKey("memory:v1");
export const LEGACY_MEMORY_STORAGE_KEY = legacyStorageKey("memory:v1");
export const SUPERMEMORY_API_KEY_STORAGE_KEY = storageKey(
  "supermemory-api-key:v1",
);
export const LEGACY_SUPERMEMORY_API_KEY_STORAGE_KEY = legacyStorageKey(
  "supermemory-api-key:v1",
);

export async function getMemorySettings(): Promise<PersonalizationMemory> {
  const stored = await getMigratedStorageValue<unknown>(
    MEMORY_STORAGE_KEY,
    LEGACY_MEMORY_STORAGE_KEY,
  );
  const parsed = memorySettingsSchema.safeParse(stored.value);
  return parsed.success ? normalizeMemorySettings(parsed.data) : defaultMemorySettings;
}

export async function saveMemorySettings(memory: PersonalizationMemory) {
  const nextMemory = normalizeMemorySettings({
    ...memory,
    provider: memory.provider ?? defaultMemorySettings.provider,
    supermemory: cleanSupermemorySettings(memory.supermemory),
    updatedAt: Date.now(),
  });

  await chrome.storage.local.set({ [MEMORY_STORAGE_KEY]: nextMemory });
  return nextMemory;
}

export async function clearMemorySettings() {
  await chrome.storage.local.set({ [MEMORY_STORAGE_KEY]: defaultMemorySettings });
  return defaultMemorySettings;
}

export async function getSupermemoryApiKey() {
  const stored = await getMigratedStorageValue<unknown>(
    SUPERMEMORY_API_KEY_STORAGE_KEY,
    LEGACY_SUPERMEMORY_API_KEY_STORAGE_KEY,
  );
  const value = stored.value;
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export async function getSupermemoryCredential(): Promise<
  MemoryCredential | undefined
> {
  const apiKey = await getSupermemoryApiKey();

  if (!apiKey) {
    return undefined;
  }

  return {
    provider: "supermemory",
    apiKey,
    source: "chrome-storage",
  };
}

export async function saveSupermemoryApiKey(apiKey: string) {
  const trimmedApiKey = apiKey.trim();

  if (!trimmedApiKey) {
    return undefined;
  }

  await chrome.storage.local.set({
    [SUPERMEMORY_API_KEY_STORAGE_KEY]: trimmedApiKey,
  });
  return trimmedApiKey;
}

export async function deleteSupermemoryApiKey() {
  await chrome.storage.local.remove([
    SUPERMEMORY_API_KEY_STORAGE_KEY,
    LEGACY_SUPERMEMORY_API_KEY_STORAGE_KEY,
  ]);
}

export function maskSupermemoryApiKey(apiKey?: string) {
  if (!apiKey) {
    return "Not saved";
  }

  if (apiKey.length <= 8) {
    return "••••";
  }

  return `${apiKey.slice(0, 4)}••••${apiKey.slice(-4)}`;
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
  const proposedEntries = [
    ...(proposal.profile?.trim()
      ? [
          createLocalMemoryEntry({
            kind: "profile",
            text: proposal.profile,
            source: "assistant",
          }),
        ]
      : []),
    ...(proposal.preferences ?? []).map((text) =>
      createLocalMemoryEntry({
        kind: "preference",
        text,
        source: "assistant",
      }),
    ),
    ...(proposal.facts ?? []).map((text) =>
      createLocalMemoryEntry({
        kind: "fact",
        text,
        source: "assistant",
      }),
    ),
  ];
  const nextMemory = normalizeMemorySettings({
    ...baseMemory,
    enabled: true,
    entries: [...memoryToEntries(baseMemory), ...proposedEntries],
    updatedAt: Date.now(),
  });

  await chrome.storage.local.set({ [MEMORY_STORAGE_KEY]: nextMemory });
  return nextMemory;
}

export async function applyMemoryToolOutput(
  currentMemory: PersonalizationMemory | undefined,
  output: unknown,
) {
  const operation = normalizeMemoryOperationOutput(output);

  if (!operation) {
    return undefined;
  }

  return applyMemoryOperation(currentMemory, operation);
}

export async function applyMemoryOperation(
  currentMemory: PersonalizationMemory | undefined,
  operation: LocalMemoryOperation,
) {
  const baseMemory = normalizeMemorySettings(
    currentMemory ?? (await getMemorySettings()),
  );
  const now = Date.now();
  const entries = [...baseMemory.entries];
  let nextEntries: LocalMemoryEntry[];

  switch (operation.type) {
    case "create":
      nextEntries = [
        createLocalMemoryEntry({
          kind: operation.kind ?? "fact",
          text: operation.text ?? "",
          source: "assistant",
          tags: operation.tags,
          confidence: operation.confidence,
          reason: operation.reason,
        }),
        ...entries,
      ];
      break;
    case "update":
      if (!operation.id) {
        return baseMemory;
      }

      nextEntries = entries.map((entry) =>
        entry.id === operation.id
          ? {
              ...entry,
              kind: operation.kind ?? entry.kind,
              text: operation.text?.trim() || entry.text,
              tags: operation.tags ?? entry.tags,
              confidence: operation.confidence ?? entry.confidence,
              reason: operation.reason,
              updatedAt: now,
            }
          : entry,
      );
      break;
    case "archive":
      if (!operation.id) {
        return baseMemory;
      }

      nextEntries = entries.map((entry) =>
        entry.id === operation.id
          ? {
              ...entry,
              status: "archived",
              reason: operation.reason,
              updatedAt: now,
            }
          : entry,
      );
      break;
    case "delete":
      if (!operation.id) {
        return baseMemory;
      }

      nextEntries = entries.filter((entry) => entry.id !== operation.id);
      break;
    case "merge": {
      const sourceIds = new Set(operation.ids ?? []);

      if (sourceIds.size === 0) {
        return baseMemory;
      }

      nextEntries = [
        createLocalMemoryEntry({
          kind: operation.kind ?? "fact",
          text: operation.text ?? "",
          source: "assistant",
          tags: operation.tags,
          confidence: operation.confidence,
          reason: operation.reason,
        }),
        ...entries.filter((entry) => !sourceIds.has(entry.id)),
      ];
      break;
    }
    default:
      nextEntries = entries;
  }

  const nextMemory = normalizeMemorySettings({
    ...baseMemory,
    enabled: true,
    provider: "agent-chrome-mem",
    entries: nextEntries,
    updatedAt: now,
  });

  await chrome.storage.local.set({ [MEMORY_STORAGE_KEY]: nextMemory });
  return nextMemory;
}

export function normalizeMemoryList(value: string) {
  return cleanList(value.split("\n"));
}

export function createLocalMemoryEntry({
  kind = "fact",
  text = "",
  source = "user",
  tags = [],
  confidence = 0.8,
  reason = "",
}: {
  kind?: LocalMemoryEntryKind;
  text?: string;
  source?: LocalMemoryEntrySource;
  tags?: string[];
  confidence?: number;
  reason?: string;
} = {}): LocalMemoryEntry {
  const now = Date.now();

  return {
    id: crypto.randomUUID(),
    kind,
    text: text.trim(),
    source,
    status: "active",
    confidence,
    tags: cleanTags(tags),
    reason: reason.trim().slice(0, 500),
    createdAt: now,
    updatedAt: now,
    lastUsedAt: 0,
  };
}

export function compactMemoryForRequest(
  memory: PersonalizationMemory,
): PersonalizationMemory {
  const normalizedMemory = normalizeMemorySettings(memory);

  return {
    ...normalizedMemory,
    profile: normalizedMemory.profile.trim().slice(0, 1500),
    preferences: normalizedMemory.preferences
      .map((item) => item.trim().slice(0, 300))
      .filter(Boolean)
      .slice(0, 20),
    facts: normalizedMemory.facts
      .map((item) => item.trim().slice(0, 300))
      .filter(Boolean)
      .slice(0, 20),
    entries: normalizedMemory.entries
      .map((entry) => ({
        ...entry,
        text: entry.text.trim().slice(0, 300),
        tags: cleanTags(entry.tags),
        reason: entry.reason.trim().slice(0, 300),
      }))
      .filter((entry) => entry.text)
      .slice(0, 50),
    supermemory: cleanSupermemorySettings(normalizedMemory.supermemory),
  };
}

export function normalizeMemorySettings(
  memory: PersonalizationMemory,
): PersonalizationMemory {
  const entries = cleanMemoryEntries(memoryToEntries(memory));
  const activeEntries = entries.filter((entry) => entry.status !== "archived");

  return {
    ...defaultMemorySettings,
    ...memory,
    provider: memory.provider ?? defaultMemorySettings.provider,
    profile: entries
      .filter((entry) => entry.status !== "archived")
      .filter((entry) => entry.kind === "profile")
      .map((entry) => entry.text)
      .join("\n")
      .slice(0, 4000),
    preferences: cleanList(
      activeEntries
        .filter((entry) => entry.kind === "preference")
        .map((entry) => entry.text),
    ),
    facts: cleanList(
      activeEntries
        .filter((entry) => entry.kind === "fact")
        .map((entry) => entry.text),
    ),
    entries,
    supermemory: cleanSupermemorySettings(memory.supermemory),
    updatedAt: memory.updatedAt ?? 0,
  };
}

function cleanSupermemorySettings(
  settings: SupermemorySettings | undefined,
): SupermemorySettings {
  return {
    containerTag:
      settings?.containerTag.trim() || defaultSupermemorySettings.containerTag,
    baseUrl: settings?.baseUrl.trim() || defaultSupermemorySettings.baseUrl,
  };
}

function cleanList(values: string[]) {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean)),
  ).slice(0, 50);
}

function cleanTags(values: string[] | undefined) {
  return Array.from(
    new Set((values ?? []).map((value) => value.trim()).filter(Boolean)),
  )
    .map((value) => value.slice(0, 40))
    .slice(0, 12);
}

function memoryToEntries(memory: PersonalizationMemory) {
  if (memory.entries.length > 0) {
    return memory.entries;
  }

  const updatedAt = memory.updatedAt || Date.now();
  const legacyEntries: LocalMemoryEntry[] = [];

  if (memory.profile.trim()) {
    legacyEntries.push(
      legacyMemoryEntry("profile", memory.profile.trim(), updatedAt),
    );
  }

  for (const preference of memory.preferences) {
    legacyEntries.push(legacyMemoryEntry("preference", preference, updatedAt));
  }

  for (const fact of memory.facts) {
    legacyEntries.push(legacyMemoryEntry("fact", fact, updatedAt));
  }

  return legacyEntries;
}

function cleanMemoryEntries(entries: LocalMemoryEntry[]) {
  const seen = new Set<string>();

  return entries
    .map((entry) => {
      const kind = localMemoryEntryKinds.includes(entry.kind) ? entry.kind : "fact";
      const text = entry.text.trim().slice(0, 1000);
      const now = Date.now();
      const source = entry.source === "assistant" ? "assistant" : "user";
      const status = localMemoryEntryStatuses.includes(entry.status)
        ? entry.status
        : "active";
      const confidence =
        Number.isFinite(entry.confidence) && entry.confidence >= 0 && entry.confidence <= 1
          ? entry.confidence
          : source === "assistant"
            ? 0.8
            : 1;

      return {
        id: entry.id.trim() || crypto.randomUUID(),
        kind,
        text,
        source,
        status,
        confidence,
        tags: cleanTags(entry.tags),
        reason: entry.reason?.trim().slice(0, 500) ?? "",
        createdAt: entry.createdAt || now,
        updatedAt: entry.updatedAt || entry.createdAt || now,
        lastUsedAt: entry.lastUsedAt || 0,
        sourceMessageId: entry.sourceMessageId,
      } satisfies LocalMemoryEntry;
    })
    .filter((entry) => {
      if (!entry.text) {
        return false;
      }

      const key = `${entry.kind}:${entry.text.toLowerCase()}`;
      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    })
    .slice(0, 100);
}

function legacyMemoryEntry(
  kind: LocalMemoryEntryKind,
  text: string,
  timestamp: number,
): LocalMemoryEntry {
  return {
    id: `legacy-${kind}-${stableHash(text)}`,
    kind,
    text,
    source: "user",
    status: "active",
    confidence: 1,
    tags: [],
    reason: "Imported from legacy memory fields.",
    createdAt: timestamp,
    updatedAt: timestamp,
    lastUsedAt: 0,
  };
}

function normalizeMemoryOperationOutput(output: unknown) {
  if (!output || typeof output !== "object") {
    return undefined;
  }

  const operation = (output as { operation?: unknown }).operation;
  const parsed = localMemoryOperationSchema.safeParse(operation);
  return parsed.success ? parsed.data : undefined;
}

function stableHash(value: string) {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return hash.toString(36);
}
