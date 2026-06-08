import { useCallback, useEffect, useState } from "react";
import type { BrowserContextPayload, ContextPreference } from "@agent-chrome/shared";
import { getActiveTabContext } from "@/lib/chrome-messaging";
import {
  getMigratedStorageValue,
  legacyStorageKey,
  storageKey,
} from "@/lib/storage-keys";

const CONTEXT_PREFERENCE_KEY = storageKey("context-preference");
const LEGACY_CONTEXT_PREFERENCE_KEY = legacyStorageKey("context-preference");

export function useActiveTabContext() {
  const [preference, setPreferenceState] =
    useState<ContextPreference>("current-page");
  const [context, setContext] = useState<BrowserContextPayload>();
  const [removed, setRemoved] = useState({
    tab: false,
    tabs: false,
    selection: false,
    pageExcerpt: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(undefined);

    try {
      const nextContext = await getActiveTabContext(preference);
      setContext(nextContext);
      setRemoved({
        tab: false,
        tabs: false,
        selection: false,
        pageExcerpt: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read page context.");
    } finally {
      setIsLoading(false);
    }
  }, [preference]);

  useEffect(() => {
    getMigratedStorageValue<ContextPreference>(
      CONTEXT_PREFERENCE_KEY,
      LEGACY_CONTEXT_PREFERENCE_KEY,
    ).then((stored) => {
      const storedPreference = stored.value as
        | ContextPreference
        | undefined;

      if (
        storedPreference === "all-pages" ||
        storedPreference === "current-page" ||
        storedPreference === "none"
      ) {
        setPreferenceState(storedPreference);
      }
    });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const activeContext: BrowserContextPayload = {
    tab: removed.tab ? undefined : context?.tab,
    tabs: removed.tabs ? undefined : context?.tabs,
    selection: removed.selection ? undefined : context?.selection,
    pageExcerpt: removed.pageExcerpt ? undefined : context?.pageExcerpt,
  };

  const setPreference = (nextPreference: ContextPreference) => {
    setPreferenceState(nextPreference);
    void chrome.storage.local.set({ [CONTEXT_PREFERENCE_KEY]: nextPreference });
  };

  return {
    context: activeContext,
    preference,
    setPreference,
    isLoading,
    error,
    refresh,
    removeScope: (scope: keyof typeof removed) =>
      setRemoved((current) => ({ ...current, [scope]: true })),
  };
}
