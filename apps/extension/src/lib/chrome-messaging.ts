import type { BrowserContextPayload, ContextPreference } from "@4gent/shared";

export type RuntimeRequest = {
  type: "GET_ACTIVE_TAB_CONTEXT";
  preference?: ContextPreference;
};

export type RuntimeResponse =
  | {
      ok: true;
      context: BrowserContextPayload;
    }
  | {
      ok: false;
      error: string;
    };

export type PageContextRequest = {
  type: "READ_PAGE_CONTEXT";
};

export type PageContextResponse = {
  selection?: string;
  pageText?: string;
};

export async function getActiveTabContext(preference: ContextPreference) {
  const response = await chrome.runtime.sendMessage<RuntimeRequest, RuntimeResponse>({
    type: "GET_ACTIVE_TAB_CONTEXT",
    preference,
  });

  if (!response.ok) {
    throw new Error(response.error);
  }

  return response.context;
}
