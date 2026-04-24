import type { BrowserContextPayload } from "@4gent/shared";

export type RuntimeRequest = {
  type: "GET_ACTIVE_TAB_CONTEXT";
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

export async function getActiveTabContext() {
  const response = await chrome.runtime.sendMessage<RuntimeRequest, RuntimeResponse>({
    type: "GET_ACTIVE_TAB_CONTEXT",
  });

  if (!response.ok) {
    throw new Error(response.error);
  }

  return response.context;
}
