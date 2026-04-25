import {
  CONTEXT_LIMITS,
  truncateText,
  type BrowserContextPayload,
  type ContextPreference,
  type TabContext,
} from "@4gent/shared";
import type {
  PageContextRequest,
  PageContextResponse,
  RuntimeRequest,
  RuntimeResponse,
} from "@/lib/chrome-messaging";
import { setProviderKeyStorageAccessLevel } from "@/lib/provider-keys";

export default defineBackground(() => {
  void setProviderKeyStorageAccessLevel();

  chrome.runtime.onInstalled.addListener(() => {
    void setProviderKeyStorageAccessLevel();

    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {
      // Older Chrome builds may not support this helper. The side panel can
      // still be opened from the extension menu.
    });
  });

  chrome.action.onClicked.addListener(async (tab) => {
    if (tab.windowId == null) {
      return;
    }

    await chrome.sidePanel.open({ windowId: tab.windowId });
  });

  chrome.runtime.onMessage.addListener((message: RuntimeRequest, _sender, sendResponse) => {
    if (message.type !== "GET_ACTIVE_TAB_CONTEXT") {
      return false;
    }

    getActiveTabContext(message.preference ?? "current-page")
      .then((context) => sendResponse({ ok: true, context } satisfies RuntimeResponse))
      .catch((error) =>
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Unable to read page context.",
        } satisfies RuntimeResponse),
      );

    return true;
  });
});

async function getActiveTabContext(
  preference: ContextPreference,
): Promise<BrowserContextPayload> {
  if (preference === "none") {
    return {};
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  const context: BrowserContextPayload = {
    tab: {
      id: tab?.id,
      url: tab?.url,
      title: tab?.title,
      favIconUrl: tab?.favIconUrl,
    },
  };

  if (preference === "all-pages") {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    context.tabs = tabs
      .map(toTabContext)
      .filter((item) => item.url || item.title)
      .slice(0, 40);
  }

  if (!tab?.id || !canRunContentScript(tab.url)) {
    return context;
  }

  try {
    const response = (await chrome.tabs.sendMessage(tab.id, {
      type: "READ_PAGE_CONTEXT",
    } satisfies PageContextRequest)) as PageContextResponse;

    if (response?.selection) {
      const selection = truncateText(response.selection, CONTEXT_LIMITS.selectionChars);
      context.selection = {
        text: selection.text,
        sourceUrl: tab.url,
      };
    }

    if (response?.pageText) {
      const excerpt = truncateText(response.pageText, CONTEXT_LIMITS.pageExcerptChars);
      context.pageExcerpt = {
        text: excerpt.text,
        strategy: response.selection ? "selection" : "visible-text",
        truncated: excerpt.truncated,
      };
    }
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content-scripts/content.js"],
    });

    const response = (await chrome.tabs.sendMessage(tab.id, {
      type: "READ_PAGE_CONTEXT",
    } satisfies PageContextRequest)) as PageContextResponse;

    if (response?.selection) {
      const selection = truncateText(response.selection, CONTEXT_LIMITS.selectionChars);
      context.selection = {
        text: selection.text,
        sourceUrl: tab.url,
      };
    }

    if (response?.pageText) {
      const excerpt = truncateText(response.pageText, CONTEXT_LIMITS.pageExcerptChars);
      context.pageExcerpt = {
        text: excerpt.text,
        strategy: response.selection ? "selection" : "visible-text",
        truncated: excerpt.truncated,
      };
    }
  }

  return context;
}

function toTabContext(tab: chrome.tabs.Tab): TabContext {
  return {
    id: tab.id,
    url: tab.url,
    title: tab.title,
    favIconUrl: tab.favIconUrl,
  };
}

function canRunContentScript(url?: string) {
  if (!url) {
    return false;
  }

  return /^https?:\/\//.test(url);
}
