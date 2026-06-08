import {
  webCredentialProviders,
  type WebCredentialProvider,
  type WebToolApiKeys,
  type WebToolCredential,
} from "@agent-chrome/shared";
import {
  getMigratedStorageValue,
  legacyStorageKey,
  storageKey,
} from "@/lib/storage-keys";

export const WEB_PROVIDER_KEYS_STORAGE_KEY = storageKey("web-provider-api-keys:v1");
export const LEGACY_WEB_PROVIDER_KEYS_STORAGE_KEY = legacyStorageKey(
  "web-provider-api-keys:v1",
);

export async function setWebProviderKeyStorageAccessLevel() {
  const storage = chrome.storage.local as chrome.storage.LocalStorageArea & {
    setAccessLevel?: (accessOptions: {
      accessLevel: "TRUSTED_CONTEXTS";
    }) => Promise<void>;
  };

  await storage
    .setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })
    .catch(() => undefined);
}

export async function getWebProviderKeys(): Promise<WebToolApiKeys> {
  const stored = await getMigratedStorageValue<unknown>(
    WEB_PROVIDER_KEYS_STORAGE_KEY,
    LEGACY_WEB_PROVIDER_KEYS_STORAGE_KEY,
  );
  return normalizeWebProviderKeys(stored.value);
}

export async function getWebProviderKey(provider: WebCredentialProvider) {
  const keys = await getWebProviderKeys();
  return keys[provider];
}

export async function saveWebProviderKey(
  provider: WebCredentialProvider,
  key: string,
) {
  const trimmedKey = key.trim();

  if (!trimmedKey) {
    return getWebProviderKeys();
  }

  const keys = await getWebProviderKeys();
  const nextKeys = { ...keys, [provider]: trimmedKey };
  await chrome.storage.local.set({ [WEB_PROVIDER_KEYS_STORAGE_KEY]: nextKeys });
  return nextKeys;
}

export async function deleteWebProviderKey(provider: WebCredentialProvider) {
  const keys = await getWebProviderKeys();
  const nextKeys = { ...keys };
  delete nextKeys[provider];
  await chrome.storage.local.set({ [WEB_PROVIDER_KEYS_STORAGE_KEY]: nextKeys });
  return nextKeys;
}

export function maskWebProviderKey(key: string) {
  const suffix = key.slice(-4);
  return suffix ? `Saved key ending in ...${suffix}` : "Saved key";
}

export async function getWebToolCredentialsForRequest(): Promise<
  WebToolCredential[]
> {
  const keys = await getWebProviderKeys();

  return webCredentialProviders.flatMap((provider) => {
    const apiKey = keys[provider];

    return apiKey
      ? [
          {
            provider,
            apiKey,
            source: "chrome-storage" as const,
          },
        ]
      : [];
  });
}

export function normalizeWebProviderKeys(value: unknown): WebToolApiKeys {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return webCredentialProviders.reduce<WebToolApiKeys>((keys, provider) => {
    const key = (value as Partial<Record<WebCredentialProvider, unknown>>)[
      provider
    ];

    if (typeof key === "string" && key.trim()) {
      keys[provider] = key;
    }

    return keys;
  }, {});
}
