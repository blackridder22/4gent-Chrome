import { useCallback, useEffect, useState } from "react";
import type { BrowserContextPayload } from "@4gent/shared";
import { getActiveTabContext } from "@/lib/chrome-messaging";

export function useActiveTabContext() {
  const [context, setContext] = useState<BrowserContextPayload>();
  const [removed, setRemoved] = useState({
    tab: false,
    selection: false,
    pageExcerpt: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(undefined);

    try {
      const nextContext = await getActiveTabContext();
      setContext(nextContext);
      setRemoved({
        tab: false,
        selection: false,
        pageExcerpt: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read page context.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const activeContext: BrowserContextPayload = {
    tab: removed.tab ? undefined : context?.tab,
    selection: removed.selection ? undefined : context?.selection,
    pageExcerpt: removed.pageExcerpt ? undefined : context?.pageExcerpt,
  };

  return {
    context: activeContext,
    isLoading,
    error,
    refresh,
    removeScope: (scope: keyof typeof removed) =>
      setRemoved((current) => ({ ...current, [scope]: true })),
  };
}
