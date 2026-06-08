import {
  CONTEXT_LIMITS,
  isChromeAgentToolName,
  truncateText,
  type BrowserContextPayload,
  type ChromeAgentToolName,
  type ContextPreference,
  type TabContext,
} from "@agent-chrome/shared";
import type {
  ChromeAgentToolResult,
  ChromeContentToolResponse,
  PageContextRequest,
  PageContextResponse,
  RuntimeRequest,
  RuntimeResponse,
} from "@/lib/chrome-messaging";
import { setProviderKeyStorageAccessLevel } from "@/lib/provider-keys";
import { setWebProviderKeyStorageAccessLevel } from "@/lib/web-provider-keys";

let selectedChromeToolTabId: number | undefined;
let chromeAgentActivityHeld = false;
const chromeAgentActivityTabIds = new Set<number>();

type ChromeToolExecutionOptions = {
  followAgentTab?: boolean;
};

export default defineBackground(() => {
  void setProviderKeyStorageAccessLevel();
  void setWebProviderKeyStorageAccessLevel();

  chrome.runtime.onInstalled.addListener(() => {
    void setProviderKeyStorageAccessLevel();
    void setWebProviderKeyStorageAccessLevel();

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
    if (message.type === "GET_ACTIVE_TAB_CONTEXT") {
      getActiveTabContext(message.preference ?? "current-page")
        .then((context) => sendResponse({ ok: true, context } satisfies RuntimeResponse))
        .catch((error) =>
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "Unable to read page context.",
          } satisfies RuntimeResponse),
        );

      return true;
    }

    if (message.type === "EXECUTE_CHROME_AGENT_TOOL") {
      if (!isChromeAgentToolName(message.toolName)) {
        sendResponse({
          ok: false,
          error: "Unknown Chrome tool.",
        } satisfies RuntimeResponse);
        return false;
      }

      executeChromeAgentTool(message.toolName, message.input, {
        followAgentTab: message.followAgentTab,
      })
        .then((result) => sendResponse({ ok: true, result } satisfies RuntimeResponse))
        .catch((error) =>
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "Unable to execute Chrome tool.",
          } satisfies RuntimeResponse),
        );

      return true;
    }

    if (message.type === "SET_CHROME_AGENT_ACTIVITY") {
      setChromeAgentActivityHeld(message.active)
        .then((active) => sendResponse({ ok: true, active } satisfies RuntimeResponse))
        .catch((error) =>
          sendResponse({
            ok: false,
            error:
              error instanceof Error
                ? error.message
                : "Unable to update Chrome agent activity.",
          } satisfies RuntimeResponse),
        );

      return true;
    }

    return false;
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

async function executeChromeAgentTool(
  toolName: ChromeAgentToolName,
  input: unknown,
  options: ChromeToolExecutionOptions = {},
): Promise<ChromeAgentToolResult> {
  const startedAt = Date.now();

  try {
    const result = await executeChromeAgentToolUnsafe(toolName, input, options);
    const runtimeState = await getChromeToolRuntimeState().catch(() => undefined);

    return {
      ...result,
      data: {
        ...(isPlainObject(result.data) ? result.data : { value: result.data }),
        durationMs: Date.now() - startedAt,
        ...(runtimeState ? { runtimeState } : {}),
      },
    };
  } catch (error) {
    return {
      ok: false,
      toolName,
      status: "failed",
      message: error instanceof Error ? error.message : "Chrome tool failed.",
      data: {
        durationMs: Date.now() - startedAt,
      },
    };
  }
}

async function executeChromeAgentToolUnsafe(
  toolName: ChromeAgentToolName,
  input: unknown,
  options: ChromeToolExecutionOptions,
): Promise<ChromeAgentToolResult> {
  switch (toolName) {
    case "list_pages":
      return listPages(toolName);
    case "select_page":
      return selectPage(toolName, input, options);
    case "new_page":
      return newPage(toolName, input, options);
    case "openAndSnapshot":
      return openAndSnapshot(toolName, input, options);
    case "close_page":
      return closePage(toolName, input);
    case "navigate_page":
      return withSelectedTabActivity(
        toolName,
        (tab) => navigatePage(toolName, tab, input),
        options,
      );
    case "handle_dialog":
      return handleDialog(toolName, input, options);
    default:
      return withSelectedTabActivity(
        toolName,
        (tab) => sendContentToolMessage(tab, toolName, input),
        options,
      );
  }
}

async function getChromeToolRuntimeState() {
  const tab = await getSelectedChromeToolTab();
  const tabId = requireTabId(tab);

  return {
    pageId: tabId,
    title: tab.title,
    url: tab.url,
    active: tab.active,
    windowId: tab.windowId,
  };
}

async function listPages(toolName: ChromeAgentToolName): Promise<ChromeAgentToolResult> {
  const tabs = await chrome.tabs.query({});
  const pages = tabs
    .filter((tab) => tab.id != null)
    .map((tab) => ({
      pageId: tab.id!,
      windowId: tab.windowId,
      title: tab.title ?? "Untitled",
      url: tab.url ?? "",
      active: Boolean(tab.active),
      selected: tab.id === selectedChromeToolTabId,
    }));

  return {
    ok: true,
    toolName,
    status: "completed",
    message: `${pages.length} browser tabs available.`,
    data: { pages },
  };
}

async function selectPage(
  toolName: ChromeAgentToolName,
  input: unknown,
  options: ChromeToolExecutionOptions,
): Promise<ChromeAgentToolResult> {
  const pageId = getNumber(input, "pageId");
  const bringToFront =
    options.followAgentTab === true || (getBoolean(input, "bringToFront") ?? false);
  const tab = await chrome.tabs.get(pageId);

  selectedChromeToolTabId = pageId;

  if (bringToFront) {
    await bringTabToFront(pageId, tab.windowId);
  }

  if (chromeAgentActivityHeld) {
    await showAgentBrowserActivity(pageId);
  }

  return {
    ok: true,
    toolName,
    status: "completed",
    message: `Selected tab ${pageId}.`,
    data: { pageId, title: tab.title, url: tab.url },
  };
}

async function newPage(
  toolName: ChromeAgentToolName,
  input: unknown,
  options: ChromeToolExecutionOptions,
): Promise<ChromeAgentToolResult> {
  const url = getString(input, "url");
  const background = getBoolean(input, "background") ?? false;
  const active = options.followAgentTab === true || !background;
  const tab = await chrome.tabs.create({ url, active });

  if (active && tab.id != null) {
    selectedChromeToolTabId = tab.id;
  }

  if (tab.id != null && active) {
    await waitForTabComplete(tab.id, getNumber(input, "timeout", { optional: true }));
  }

  if (tab.id != null && chromeAgentActivityHeld) {
    await showAgentBrowserActivity(tab.id);
  }

  return {
    ok: true,
    toolName,
    status: "completed",
    message: active ? "Opened a new tab." : "Opened a background tab.",
    data: { pageId: tab.id, title: tab.title, url: tab.url },
  };
}

async function openAndSnapshot(
  toolName: ChromeAgentToolName,
  input: unknown,
  options: ChromeToolExecutionOptions,
): Promise<ChromeAgentToolResult> {
  const target = getString(input, "target", { optional: true }) ?? "current-tab";
  const verbose = getBoolean(input, "verbose") ?? false;
  let openResult: ChromeAgentToolResult;
  let snapshotTab: chrome.tabs.Tab;

  if (target === "new-tab") {
    const url = getString(input, "url");
    const active = options.followAgentTab === true || !(getBoolean(input, "background") ?? false);
    const tab = await chrome.tabs.create({ url, active });
    const tabId = requireTabId(tab);

    selectedChromeToolTabId = tabId;
    await waitForTabComplete(tabId, getNumber(input, "timeout", { optional: true }));
    if (options.followAgentTab) {
      await bringTabToFront(tabId, tab.windowId);
    }
    if (chromeAgentActivityHeld) {
      await showAgentBrowserActivity(tabId);
    }

    snapshotTab = await chrome.tabs.get(tabId);
    openResult = {
      ok: true,
      toolName,
      status: "completed",
      message: active ? "Opened a new tab." : "Opened a background tab.",
      data: {
        pageId: snapshotTab.id,
        title: snapshotTab.title,
        url: snapshotTab.url,
      },
    };
  } else {
    openResult = await withSelectedTabActivity(
      toolName,
      (tab) => navigatePage(toolName, tab, {
        type: "url",
        url: getString(input, "url"),
        timeout: getNumber(input, "timeout", { optional: true }),
      }),
      options,
    );
    snapshotTab = await getSelectedChromeToolTab();
  }

  const snapshotResult = await sendContentToolMessage(snapshotTab, "take_snapshot", {
    verbose,
  });

  return {
    ok: snapshotResult.ok,
    toolName,
    status: snapshotResult.status,
    message: snapshotResult.ok
      ? "Opened the URL and captured a fresh snapshot."
      : snapshotResult.message,
    data: {
      opened: openResult.data,
      snapshot: snapshotResult.data,
    },
  };
}

async function closePage(
  toolName: ChromeAgentToolName,
  input: unknown,
): Promise<ChromeAgentToolResult> {
  const pageId = getNumber(input, "pageId");
  const tabs = await chrome.tabs.query({});

  if (tabs.filter((tab) => tab.id != null).length <= 1) {
    return {
      ok: false,
      toolName,
      status: "unsupported",
      message: "Cannot close the last open browser tab.",
    };
  }

  await chrome.tabs.remove(pageId);
  if (selectedChromeToolTabId === pageId) {
    selectedChromeToolTabId = undefined;
  }

  return {
    ok: true,
    toolName,
    status: "completed",
    message: `Closed tab ${pageId}.`,
    data: { pageId },
  };
}

async function navigatePage(
  toolName: ChromeAgentToolName,
  tab: chrome.tabs.Tab,
  input: unknown,
): Promise<ChromeAgentToolResult> {
  const tabId = requireTabId(tab);
  const type = getString(input, "type", { optional: true }) ?? (hasKey(input, "url") ? "url" : "reload");
  const timeout = getNumber(input, "timeout", { optional: true });

  if (getString(input, "initScript", { optional: true })) {
    return {
      ok: false,
      toolName,
      status: "unsupported",
      message: "initScript is not supported by the extension Chrome tool bridge yet.",
    };
  }

  if (type === "url") {
    const url = getString(input, "url");
    await chrome.tabs.update(tabId, { url });
    await waitForTabComplete(tabId, timeout);
    const updated = await chrome.tabs.get(tabId);

    return {
      ok: true,
      toolName,
      status: "completed",
      message: "Navigated the selected tab.",
      data: { pageId: tabId, title: updated.title, url: updated.url },
    };
  }

  if (type === "reload") {
    await chrome.tabs.reload(tabId, {
      bypassCache: getBoolean(input, "ignoreCache") ?? false,
    });
    await waitForTabComplete(tabId, timeout);
    const updated = await chrome.tabs.get(tabId);

    return {
      ok: true,
      toolName,
      status: "completed",
      message: "Reloaded the selected tab.",
      data: { pageId: tabId, title: updated.title, url: updated.url },
    };
  }

  if (type === "back" || type === "forward") {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (direction) => {
        if (direction === "back") {
          history.back();
        } else {
          history.forward();
        }
      },
      args: [type],
    });
    await delay(400);

    return {
      ok: true,
      toolName,
      status: "completed",
      message: type === "back" ? "Moved back in browser history." : "Moved forward in browser history.",
      data: { pageId: tabId },
    };
  }

  return {
    ok: false,
    toolName,
    status: "unsupported",
    message: `Unsupported navigation type: ${type}.`,
  };
}

async function handleDialog(
  toolName: ChromeAgentToolName,
  input: unknown,
  options: ChromeToolExecutionOptions,
): Promise<ChromeAgentToolResult> {
  const tab = await getSelectedChromeToolTab();
  const tabId = requireTabId(tab);
  const action = getString(input, "action");
  const promptText = getString(input, "promptText", { optional: true });

  if (action !== "accept" && action !== "dismiss") {
    throw new Error("Dialog action must be accept or dismiss.");
  }

  if (options.followAgentTab) {
    await bringTabToFront(tabId, tab.windowId);
  }

  await withDebugger(tabId, async () => {
    await chrome.debugger.sendCommand(
      { tabId },
      "Page.handleJavaScriptDialog",
      {
        accept: action === "accept",
        promptText,
      },
    );
  });

  return {
    ok: true,
    toolName,
    status: "completed",
    message: action === "accept" ? "Accepted the browser dialog." : "Dismissed the browser dialog.",
    data: { pageId: tabId, action },
  };
}

async function sendContentToolMessage(
  tab: chrome.tabs.Tab,
  toolName: ChromeAgentToolName,
  input: unknown,
): Promise<ChromeAgentToolResult> {
  const tabId = requireTabId(tab);

  if (!canRunContentScript(tab.url)) {
    return {
      ok: false,
      toolName,
      status: "unsupported",
      message: "Chrome tools can only run on http and https pages.",
      data: { pageId: tabId, url: tab.url },
    };
  }

  const response = await sendContentMessage(tabId, {
    type: "EXECUTE_CHROME_CONTENT_TOOL",
    toolName,
    input,
  });

  if (!response.ok) {
    throw new Error(response.error);
  }

  const updated = await chrome.tabs.get(tabId).catch(() => tab);

  return {
    ...response.result,
    data: {
      ...(isPlainObject(response.result.data)
        ? response.result.data
        : { value: response.result.data }),
      pageId: tabId,
      tab: {
        title: updated.title,
        url: updated.url,
        active: updated.active,
        windowId: updated.windowId,
      },
    },
  };
}

async function withSelectedTabActivity(
  toolName: ChromeAgentToolName,
  execute: (tab: chrome.tabs.Tab) => Promise<ChromeAgentToolResult>,
  options: ChromeToolExecutionOptions,
) {
  const tab = await getSelectedChromeToolTab();
  const tabId = requireTabId(tab);

  if (options.followAgentTab) {
    await bringTabToFront(tabId, tab.windowId);
  }

  await showAgentBrowserActivity(tabId);
  try {
    return await execute(tab);
  } finally {
    if (chromeAgentActivityHeld) {
      await showAgentBrowserActivity(tabId);
    } else {
      await hideAgentBrowserActivity(tabId);
    }
  }
}

async function getSelectedChromeToolTab() {
  if (selectedChromeToolTabId != null) {
    try {
      return await chrome.tabs.get(selectedChromeToolTabId);
    } catch {
      selectedChromeToolTabId = undefined;
    }
  }

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (activeTab?.id != null) {
    selectedChromeToolTabId = activeTab.id;
    return activeTab;
  }

  const [fallbackTab] = await chrome.tabs.query({ active: true });
  if (fallbackTab?.id != null) {
    selectedChromeToolTabId = fallbackTab.id;
    return fallbackTab;
  }

  throw new Error("No active browser tab is available.");
}

async function sendContentMessage(tabId: number, message: PageContextRequest) {
  try {
    return (await chrome.tabs.sendMessage(tabId, message)) as ChromeContentToolResponse;
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content-scripts/content.js"],
    });

    return (await chrome.tabs.sendMessage(tabId, message)) as ChromeContentToolResponse;
  }
}

async function setChromeAgentActivityHeld(active: boolean) {
  chromeAgentActivityHeld = active;

  if (!active) {
    const tabIds = [...chromeAgentActivityTabIds];
    chromeAgentActivityTabIds.clear();
    await Promise.all(tabIds.map((tabId) => setAgentBrowserActivity(tabId, false)));
    return false;
  }

  const tab = await getSelectedChromeToolTab().catch(() => undefined);
  if (tab?.id != null) {
    await showAgentBrowserActivity(tab.id);
  }

  return true;
}

async function showAgentBrowserActivity(tabId: number) {
  chromeAgentActivityTabIds.add(tabId);
  await setAgentBrowserActivity(tabId, true);
}

async function hideAgentBrowserActivity(tabId: number) {
  chromeAgentActivityTabIds.delete(tabId);
  await setAgentBrowserActivity(tabId, false);
}

async function setAgentBrowserActivity(tabId: number, active: boolean) {
  try {
    await sendContentMessage(tabId, {
      type: "SET_AGENT_BROWSER_ACTIVITY",
      active,
    });
  } catch {
    // Restricted pages and navigations may reject content-script messages.
  }
}

async function bringTabToFront(tabId: number, windowId?: number) {
  await chrome.tabs.update(tabId, { active: true });
  if (windowId != null) {
    await chrome.windows.update(windowId, { focused: true });
  }
}

async function withDebugger(tabId: number, execute: () => Promise<void>) {
  const target = { tabId };
  let attached = false;

  try {
    await chrome.debugger.attach(target, "1.3");
    attached = true;
    await execute();
  } finally {
    if (attached) {
      await chrome.debugger.detach(target).catch(() => undefined);
    }
  }
}

async function waitForTabComplete(tabId: number, timeoutMs?: number) {
  const timeout = timeoutMs === 0 ? 0 : timeoutMs ?? 10_000;

  if (timeout === 0) {
    return;
  }

  const tab = await chrome.tabs.get(tabId);
  if (tab.status === "complete") {
    return;
  }

  await new Promise<void>((resolve) => {
    const timeoutId = setTimeout(done, timeout);

    function done() {
      clearTimeout(timeoutId);
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }

    function listener(updatedTabId: number, changeInfo: { status?: string }) {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        done();
      }
    }

    chrome.tabs.onUpdated.addListener(listener);
  });
}

function requireTabId(tab: chrome.tabs.Tab) {
  if (tab.id == null) {
    throw new Error("Selected browser tab does not have an ID.");
  }

  return tab.id;
}

function getString(
  input: unknown,
  key: string,
  options?: { optional?: boolean },
): string | undefined {
  const value = getObjectValue(input, key);
  if (typeof value === "string") {
    return value;
  }

  if (options?.optional) {
    return undefined;
  }

  throw new Error(`Missing string input: ${key}.`);
}

function getNumber(
  input: unknown,
  key: string,
  options?: { optional?: boolean },
): number {
  const value = getObjectValue(input, key);
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (options?.optional) {
    return undefined as never;
  }

  throw new Error(`Missing numeric input: ${key}.`);
}

function getBoolean(input: unknown, key: string): boolean | undefined {
  const value = getObjectValue(input, key);
  return typeof value === "boolean" ? value : undefined;
}

function hasKey(input: unknown, key: string) {
  return Boolean(input && typeof input === "object" && key in input);
}

function getObjectValue(input: unknown, key: string) {
  return input && typeof input === "object"
    ? (input as Record<string, unknown>)[key]
    : undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function canRunContentScript(url?: string) {
  if (!url) {
    return false;
  }

  return /^https?:\/\//.test(url);
}
