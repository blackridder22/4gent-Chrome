import {
  cloudProviders,
  getModelProvider,
  isCloudProvider,
  type CloudProvider,
  type ModelId,
  type ProviderApiKeys,
  type ProviderCredential,
} from "@agent-chrome/shared";
import {
  getMigratedStorageValue,
  legacyStorageKey,
  storageKey,
} from "@/lib/storage-keys";

export const PROVIDER_KEYS_STORAGE_KEY = storageKey("provider-api-keys:v1");
export const LEGACY_PROVIDER_KEYS_STORAGE_KEY = legacyStorageKey(
  "provider-api-keys:v1",
);

export async function setProviderKeyStorageAccessLevel() {
  const storage = chrome.storage.local as chrome.storage.LocalStorageArea & {
    setAccessLevel?: (accessOptions: {
      accessLevel: "TRUSTED_CONTEXTS";
    }) => Promise<void>;
  };

  await storage
    .setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })
    .catch(() => undefined);
}

export async function getProviderKeys(): Promise<ProviderApiKeys> {
  const stored = await getMigratedStorageValue<unknown>(
    PROVIDER_KEYS_STORAGE_KEY,
    LEGACY_PROVIDER_KEYS_STORAGE_KEY,
  );
  return normalizeProviderKeys(stored.value);
}

export async function getProviderKey(provider: CloudProvider) {
  const keys = await getProviderKeys();
  return keys[provider];
}

export async function saveProviderKey(provider: CloudProvider, key: string) {
  const trimmedKey = key.trim();

  if (!trimmedKey) {
    return getProviderKeys();
  }

  const keys = await getProviderKeys();
  const nextKeys = { ...keys, [provider]: trimmedKey };
  await chrome.storage.local.set({ [PROVIDER_KEYS_STORAGE_KEY]: nextKeys });
  return nextKeys;
}

export async function deleteProviderKey(provider: CloudProvider) {
  const keys = await getProviderKeys();
  const nextKeys = { ...keys };
  delete nextKeys[provider];
  await chrome.storage.local.set({ [PROVIDER_KEYS_STORAGE_KEY]: nextKeys });
  return nextKeys;
}

export function maskProviderKey(key: string) {
  const suffix = key.slice(-4);
  return suffix ? `Saved key ending in ...${suffix}` : "Saved key";
}

export async function getProviderCredentialForModel(
  modelId: ModelId,
): Promise<ProviderCredential | undefined> {
  const provider = getModelProvider(modelId);

  if (!isCloudProvider(provider)) {
    return undefined;
  }

  const apiKey = await getProviderKey(provider);

  if (!apiKey) {
    return undefined;
  }

  return {
    provider,
    apiKey,
    source: "chrome-storage",
  };
}

export function normalizeProviderKeys(value: unknown): ProviderApiKeys {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return cloudProviders.reduce<ProviderApiKeys>((keys, provider) => {
    const key = (value as Partial<Record<CloudProvider, unknown>>)[provider];

    if (typeof key === "string" && key.trim()) {
      keys[provider] = key;
    }

    return keys;
  }, {});
}
