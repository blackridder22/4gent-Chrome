export const STORAGE_NAMESPACE = "agent-chrome";
export const LEGACY_STORAGE_NAMESPACE = "4gent";

export function storageKey(name: string) {
  return `${STORAGE_NAMESPACE}:${name}`;
}

export function legacyStorageKey(name: string) {
  return `${LEGACY_STORAGE_NAMESPACE}:${name}`;
}

export type MigratedStorageValue<T> = {
  value: T | undefined;
  key: string;
  migrated: boolean;
};

export async function getMigratedStorageValue<T>(
  key: string,
  legacyKey: string,
): Promise<MigratedStorageValue<T>> {
  const stored = await chrome.storage.local.get([key, legacyKey]);

  if (stored[key] !== undefined) {
    return {
      value: stored[key] as T,
      key,
      migrated: false,
    };
  }

  if (stored[legacyKey] !== undefined) {
    const value = stored[legacyKey] as T;
    await chrome.storage.local.set({ [key]: value });

    return {
      value,
      key: legacyKey,
      migrated: true,
    };
  }

  return {
    value: undefined,
    key,
    migrated: false,
  };
}

export async function getMigratedStorageValues<
  T extends Record<string, { key: string; legacyKey: string }>,
>(keys: T): Promise<{
  [K in keyof T]: MigratedStorageValue<unknown>;
}> {
  const lookupKeys = Object.values(keys).flatMap(({ key, legacyKey }) => [
    key,
    legacyKey,
  ]);
  const stored = await chrome.storage.local.get(lookupKeys);
  const migrations: Record<string, unknown> = {};
  const result = {} as {
    [K in keyof T]: MigratedStorageValue<unknown>;
  };

  for (const [name, { key, legacyKey }] of Object.entries(keys)) {
    if (stored[key] !== undefined) {
      result[name as keyof T] = {
        value: stored[key],
        key,
        migrated: false,
      };
      continue;
    }

    if (stored[legacyKey] !== undefined) {
      migrations[key] = stored[legacyKey];
      result[name as keyof T] = {
        value: stored[legacyKey],
        key: legacyKey,
        migrated: true,
      };
      continue;
    }

    result[name as keyof T] = {
      value: undefined,
      key,
      migrated: false,
    };
  }

  if (Object.keys(migrations).length > 0) {
    await chrome.storage.local.set(migrations);
  }

  return result;
}
