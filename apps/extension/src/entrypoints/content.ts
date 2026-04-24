import type { PageContextRequest, PageContextResponse } from "@/lib/chrome-messaging";

export default defineContentScript({
  matches: ["http://*/*", "https://*/*"],
  main() {
    chrome.runtime.onMessage.addListener(
      (message: PageContextRequest, _sender, sendResponse) => {
        if (message.type !== "READ_PAGE_CONTEXT") {
          return false;
        }

        sendResponse(readPageContext());
        return false;
      },
    );
  },
});

function readPageContext(): PageContextResponse {
  const selection = window.getSelection()?.toString().trim() || undefined;
  const pageText = collectVisibleText();

  return {
    selection,
    pageText,
  };
}

function collectVisibleText() {
  const candidates = [
    document.querySelector("main"),
    document.querySelector("article"),
    document.body,
  ].filter(Boolean) as HTMLElement[];

  const text = candidates[0]?.innerText ?? "";

  return text.replace(/\s+/g, " ").trim();
}
