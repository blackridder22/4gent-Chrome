import type {
  ChromeAgentToolResult,
  ChromeContentToolResponse,
  PageContextRequest,
  PageContextResponse,
} from "@/lib/chrome-messaging";
import type { ChromeAgentToolName } from "@agent-chrome/shared";

const uidMap = new Map<string, Element>();
let uidCounter = 0;
let currentSnapshotId: string | undefined;
let currentSnapshotUrl: string | undefined;
let currentSnapshotCreatedAt = 0;

export default defineContentScript({
  matches: ["http://*/*", "https://*/*"],
  main() {
    chrome.runtime.onMessage.addListener(
      (message: PageContextRequest, _sender, sendResponse) => {
        if (message.type === "READ_PAGE_CONTEXT") {
          sendResponse(readPageContext());
          return false;
        }

        if (message.type === "SET_AGENT_BROWSER_ACTIVITY") {
          setAgentBrowserActivity(message.active);
          sendResponse({
            ok: true,
            result: {
              ok: true,
              toolName: "take_snapshot",
              status: "completed",
              message: message.active ? "Browser activity overlay shown." : "Browser activity overlay hidden.",
            },
          } satisfies ChromeContentToolResponse);
          return false;
        }

        if (message.type === "EXECUTE_CHROME_CONTENT_TOOL") {
          executeContentTool(message.toolName, message.input)
            .then((result) =>
              sendResponse({
                ok: true,
                result,
              } satisfies ChromeContentToolResponse),
            )
            .catch((error) =>
              sendResponse({
                ok: false,
                error: error instanceof Error ? error.message : "Chrome content tool failed.",
              } satisfies ChromeContentToolResponse),
            );
          return true;
        }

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

async function executeContentTool(
  toolName: ChromeAgentToolName,
  input: unknown,
): Promise<ChromeAgentToolResult> {
  switch (toolName) {
    case "take_snapshot":
      return takeSnapshot(getBoolean(input, "verbose") ?? false);
    case "clickAndSnapshot":
      return clickAndSnapshot(toolName, input);
    case "fillAndSnapshot":
      return fillAndSnapshot(toolName, input);
    case "click":
      return clickElement(toolName, input);
    case "click_at":
      return clickAt(toolName, input);
    case "drag":
      return dragElement(toolName, input);
    case "fill":
      return fillSingleElement(toolName, input);
    case "fill_form":
      return fillForm(toolName, input);
    case "hover":
      return hoverElement(toolName, input);
    case "press_key":
      return pressKey(toolName, input);
    case "type_text":
      return typeText(toolName, input);
    case "upload_file":
      return uploadFile(toolName, input);
    case "wait_for":
      return waitForText(toolName, input);
    default:
      return {
        ok: false,
        toolName,
        status: "unsupported",
        message: `${toolName} cannot run inside the page content script.`,
      };
  }
}

function snapshotAfterAction(
  toolName: ChromeAgentToolName,
  message: string,
  input: unknown,
  data?: Record<string, unknown>,
): ChromeAgentToolResult {
  const snapshot = takeSnapshot(getBoolean(input, "verbose") ?? false).data;

  return {
    ok: true,
    toolName,
    status: "completed",
    message,
    data: {
      ...data,
      ...getSnapshotState(),
      snapshot,
    },
  };
}

function takeSnapshot(verbose = false): ChromeAgentToolResult {
  uidMap.clear();
  uidCounter = 0;
  currentSnapshotId = createSnapshotId();
  currentSnapshotUrl = location.href;
  currentSnapshotCreatedAt = Date.now();

  const lines: string[] = [];
  const maxNodes = verbose ? 500 : 250;
  const root = document.body;

  if (!root) {
    return {
      ok: false,
      toolName: "take_snapshot",
      status: "failed",
      message: "The page does not have a document body.",
    };
  }

  walkSnapshot(root, 0, lines, maxNodes, verbose);

  return {
    ok: true,
    toolName: "take_snapshot",
    status: "completed",
    message: `Captured ${uidMap.size} actionable elements from the page.`,
    data: {
      snapshotId: currentSnapshotId,
      title: document.title,
      url: location.href,
      snapshot: lines.join("\n"),
      elementCount: uidMap.size,
      truncated: uidMap.size >= maxNodes,
      focusedElement: describeFocusedElement(),
    },
  };
}

function walkSnapshot(
  element: Element,
  depth: number,
  lines: string[],
  maxNodes: number,
  verbose: boolean,
) {
  if (uidMap.size >= maxNodes || !isVisibleElement(element)) {
    return;
  }

  const isUseful = verbose || isActionableElement(element) || isSemanticElement(element);
  if (isUseful) {
    const uid = nextUid();
    uidMap.set(uid, element);
    lines.push(formatSnapshotLine(element, uid, depth));
  }

  for (const child of Array.from(element.children)) {
    walkSnapshot(child, Math.min(depth + 1, 8), lines, maxNodes, verbose);
    if (uidMap.size >= maxNodes) {
      break;
    }
  }
}

function formatSnapshotLine(element: Element, uid: string, depth: number) {
  const indent = "  ".repeat(Math.min(depth, 8));
  const role = getElementRole(element);
  const name = compactInlineText(getElementName(element));
  const state = getElementState(element);
  const suffix = [name ? `"${name}"` : undefined, state].filter(Boolean).join(" ");

  return `${indent}${role} [uid=${uid}]${suffix ? ` ${suffix}` : ""}`;
}

function clickElement(
  toolName: ChromeAgentToolName,
  input: unknown,
): ChromeAgentToolResult {
  const element = requireSnapshotElement(input);
  scrollIntoView(element);
  focusElement(element);
  dispatchMouseSequence(element, getBoolean(input, "dblClick") ? "dblclick" : "click");

  return contentResult(toolName, "Clicked the selected element.", input);
}

function clickAndSnapshot(
  toolName: ChromeAgentToolName,
  input: unknown,
): ChromeAgentToolResult {
  const element = requireSnapshotElement(input);
  scrollIntoView(element);
  focusElement(element);
  dispatchMouseSequence(element, getBoolean(input, "dblClick") ? "dblclick" : "click");

  return snapshotAfterAction(toolName, "Clicked the selected element and captured a fresh snapshot.", input);
}

function clickAt(toolName: ChromeAgentToolName, input: unknown): ChromeAgentToolResult {
  const x = getNumber(input, "x");
  const y = getNumber(input, "y");
  const element = document.elementFromPoint(x, y);

  if (!element) {
    return {
      ok: false,
      toolName,
      status: "failed",
      message: `No page element exists at (${x}, ${y}).`,
    };
  }

  dispatchMouseAt(element, x, y, "click");

  return contentResult(toolName, `Clicked at (${x}, ${y}).`, input);
}

function hoverElement(
  toolName: ChromeAgentToolName,
  input: unknown,
): ChromeAgentToolResult {
  const element = requireSnapshotElement(input);
  scrollIntoView(element);
  const point = getCenterPoint(element);
  dispatchMouseAt(element, point.x, point.y, "mouseover");
  dispatchMouseAt(element, point.x, point.y, "mousemove");

  return contentResult(toolName, "Hovered the selected element.", input);
}

function dragElement(
  toolName: ChromeAgentToolName,
  input: unknown,
): ChromeAgentToolResult {
  const from = requireSnapshotElement(input, "from_uid");
  const to = requireSnapshotElementByUid(getString(input, "to_uid"));
  scrollIntoView(from);
  scrollIntoView(to);

  const fromPoint = getCenterPoint(from);
  const toPoint = getCenterPoint(to);
  const dataTransfer = createDataTransfer();

  dispatchDragEvent(from, "dragstart", fromPoint, dataTransfer);
  dispatchMouseAt(from, fromPoint.x, fromPoint.y, "mousedown");
  dispatchMouseAt(to, toPoint.x, toPoint.y, "mousemove");
  dispatchDragEvent(to, "dragenter", toPoint, dataTransfer);
  dispatchDragEvent(to, "dragover", toPoint, dataTransfer);
  dispatchDragEvent(to, "drop", toPoint, dataTransfer);
  dispatchMouseAt(to, toPoint.x, toPoint.y, "mouseup");
  dispatchDragEvent(from, "dragend", toPoint, dataTransfer);

  return contentResult(toolName, "Dragged the selected element.", input);
}

function fillSingleElement(
  toolName: ChromeAgentToolName,
  input: unknown,
): ChromeAgentToolResult {
  const element = requireSnapshotElement(input);
  fillElement(element, getString(input, "value"));

  return contentResult(toolName, "Filled the selected element.", input);
}

function fillAndSnapshot(
  toolName: ChromeAgentToolName,
  input: unknown,
): ChromeAgentToolResult {
  const element = requireSnapshotElement(input);
  fillElement(element, getString(input, "value"));

  const submitKey = getString(input, "submitKey", { optional: true });
  if (submitKey) {
    pressKey("press_key", {
      key: submitKey,
      snapshotId: getString(input, "snapshotId"),
      uid: getString(input, "uid"),
    });
  }

  return snapshotAfterAction(
    toolName,
    "Filled the selected element and captured a fresh snapshot.",
    input,
    {
      submittedWith: submitKey,
    },
  );
}

function fillForm(toolName: ChromeAgentToolName, input: unknown): ChromeAgentToolResult {
  validateSnapshotInput(input);
  const elements = getArray(input, "elements");
  const filled: Array<{ uid: string }> = [];

  for (const item of elements) {
    const uid = getString(item, "uid");
    const element = requireSnapshotElementByUid(uid);
    fillElement(element, getString(item, "value"));
    filled.push({ uid });
  }

  return contentResult(toolName, `Filled ${filled.length} form fields.`, input, {
    filled,
  });
}

function pressKey(toolName: ChromeAgentToolName, input: unknown): ChromeAgentToolResult {
  const keySpec = getString(input, "key");
  const parsed = parseKeySpec(keySpec);

  if (parsed.key === "Tab") {
    moveFocus(parsed.shiftKey ? -1 : 1);
  } else if (parsed.key === "Escape") {
    blurActiveElement();
  } else if (parsed.key === "Enter") {
    const target = getOptionalSnapshotTarget(input) ?? getKeyboardTarget();
    dispatchKeyboard(target, parsed, "keydown");
    submitClosestForm(target);
    dispatchKeyboard(target, parsed, "keyup");
  } else if (parsed.key === "Backspace") {
    const target = getOptionalSnapshotTarget(input) ?? getKeyboardTarget();
    dispatchKeyboard(target, parsed, "keydown");
    deleteBackward(target);
    dispatchKeyboard(target, parsed, "keyup");
  } else {
    const target = getOptionalSnapshotTarget(input) ?? getKeyboardTarget();
    dispatchKeyboard(target, parsed, "keydown");
    dispatchKeyboard(target, parsed, "keyup");
  }

  return contentResult(toolName, `Pressed ${keySpec}.`, input);
}

function typeText(toolName: ChromeAgentToolName, input: unknown): ChromeAgentToolResult {
  const text = getString(input, "text");
  const target = getOptionalSnapshotTarget(input) ?? getKeyboardTarget();

  insertText(target, text);

  const submitKey = getString(input, "submitKey", { optional: true });
  if (submitKey) {
    pressKey("press_key", { key: submitKey });
  }

  return contentResult(toolName, "Typed text into the focused element.", input, {
    textLength: text.length,
    submitKey,
  });
}

function uploadFile(
  toolName: ChromeAgentToolName,
  input: unknown,
): ChromeAgentToolResult {
  const element = requireSnapshotElement(input);
  const uid = getString(input, "uid");

  return {
    ok: false,
    toolName,
    status: "unsupported",
    message:
      "Uploading by local file path is not available from a browser extension. Use a user-selected attachment flow before calling upload_file.",
    data: {
      uid,
      element: describeElement(element),
      requestedPath: getString(input, "filePath", { optional: true }),
      ...getSnapshotState(),
    },
  };
}

async function waitForText(
  toolName: ChromeAgentToolName,
  input: unknown,
): Promise<ChromeAgentToolResult> {
  const texts = getArray(input, "text").filter((item): item is string => typeof item === "string");
  const timeout = getNumber(input, "timeout", { optional: true }) ?? 10_000;
  const startedAt = Date.now();

  while (Date.now() - startedAt <= timeout) {
    const pageText = collectVisibleText().toLowerCase();
    const match = texts.find((text) => pageText.includes(text.toLowerCase()));

    if (match) {
      return {
        ok: true,
        toolName,
        status: "completed",
        message: `Found text: ${match}`,
        data: { match, ...getSnapshotState() },
      };
    }

    await delay(250);
  }

  return {
    ok: false,
    toolName,
    status: "failed",
    message: `Timed out waiting for: ${texts.join(", ")}`,
    data: { timeoutMs: timeout, ...getSnapshotState() },
  };
}

function contentResult(
  toolName: ChromeAgentToolName,
  message: string,
  input: unknown,
  data?: Record<string, unknown>,
): ChromeAgentToolResult {
  const includeSnapshot = getBoolean(input, "includeSnapshot") ?? false;
  const snapshot = includeSnapshot ? takeSnapshot(false).data : undefined;

  return {
    ok: true,
    toolName,
    status: "completed",
    message,
    data: {
      ...data,
      ...getSnapshotState(),
      ...(snapshot ? { snapshot } : {}),
    },
  };
}

function fillElement(element: Element, value: string) {
  scrollIntoView(element);
  focusElement(element);

  if (element instanceof HTMLSelectElement) {
    element.value = value;
    dispatchInputEvents(element);
    return;
  }

  if (element instanceof HTMLInputElement) {
    if (element.type === "checkbox" || element.type === "radio") {
      element.checked = value === "true" || value === "1" || value.toLowerCase() === "yes";
    } else {
      setNativeValue(element, value);
    }
    dispatchInputEvents(element);
    return;
  }

  if (element instanceof HTMLTextAreaElement) {
    setNativeValue(element, value);
    dispatchInputEvents(element);
    return;
  }

  if (isContentEditable(element)) {
    element.textContent = value;
    dispatchInputEvents(element);
    return;
  }

  throw new Error("Selected element cannot be filled.");
}

function insertText(target: Element, text: string) {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? target.value.length;
    target.setRangeText(text, start, end, "end");
    dispatchInputEvents(target);
    return;
  }

  if (isContentEditable(target)) {
    const selection = window.getSelection();
    if (selection?.rangeCount) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    } else {
      target.append(document.createTextNode(text));
    }
    dispatchInputEvents(target);
    return;
  }

  throw new Error("No focused text field is available for type_text.");
}

function deleteBackward(target: Element) {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? target.value.length;

    if (start !== end) {
      target.setRangeText("", start, end, "end");
    } else if (start > 0) {
      target.setRangeText("", start - 1, start, "end");
    }

    dispatchInputEvents(target);
  }
}

function setNativeValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) {
  const prototype = Object.getPrototypeOf(element) as HTMLInputElement | HTMLTextAreaElement;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");

  if (descriptor?.set) {
    descriptor.set.call(element, value);
  } else {
    element.value = value;
  }
}

function dispatchInputEvents(element: Element) {
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

function dispatchMouseSequence(element: Element, finalType: "click" | "dblclick") {
  const point = getCenterPoint(element);
  dispatchMouseAt(element, point.x, point.y, "mouseover");
  dispatchMouseAt(element, point.x, point.y, "mousedown");
  dispatchMouseAt(element, point.x, point.y, "mouseup");

  if (finalType === "dblclick") {
    if (element instanceof HTMLElement && typeof element.click === "function") {
      element.click();
    }
    dispatchMouseAt(element, point.x, point.y, "dblclick");
  } else if (element instanceof HTMLElement && typeof element.click === "function") {
    element.click();
  } else {
    dispatchMouseAt(element, point.x, point.y, "click");
  }
}

function dispatchMouseAt(element: Element, x: number, y: number, type: string) {
  element.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: x,
      clientY: y,
      view: window,
    }),
  );
}

function dispatchDragEvent(
  element: Element,
  type: string,
  point: { x: number; y: number },
  dataTransfer: DataTransfer | undefined,
) {
  element.dispatchEvent(
    new DragEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: point.x,
      clientY: point.y,
      dataTransfer,
    }),
  );
}

function dispatchKeyboard(
  target: Element,
  parsed: ParsedKey,
  type: "keydown" | "keyup",
) {
  target.dispatchEvent(
    new KeyboardEvent(type, {
      key: parsed.key,
      code: parsed.code,
      ctrlKey: parsed.ctrlKey,
      shiftKey: parsed.shiftKey,
      altKey: parsed.altKey,
      metaKey: parsed.metaKey,
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  );
}

function createDataTransfer() {
  try {
    return new DataTransfer();
  } catch {
    return undefined;
  }
}

function getKeyboardTarget() {
  const active = document.activeElement;
  if (active && active !== document.body && active !== document.documentElement) {
    return active;
  }

  throw new Error("No focused page element is available.");
}

function moveFocus(direction: 1 | -1) {
  const focusable = Array.from(
    document.querySelectorAll<HTMLElement>(
      "a[href], button, input, textarea, select, details, [tabindex]:not([tabindex='-1']), [contenteditable='true']",
    ),
  ).filter((element) => !element.hasAttribute("disabled") && isVisibleElement(element));

  if (focusable.length === 0) {
    return;
  }

  const index = focusable.indexOf(document.activeElement as HTMLElement);
  const nextIndex = index === -1 ? 0 : (index + direction + focusable.length) % focusable.length;
  focusable[nextIndex]?.focus();
}

function blurActiveElement() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

function submitClosestForm(target: Element) {
  const form = target.closest("form");
  if (form instanceof HTMLFormElement) {
    if (typeof form.requestSubmit === "function") {
      form.requestSubmit();
    } else {
      form.submit();
    }
  }
}

function requireSnapshotElement(input: unknown, uidKey = "uid") {
  validateSnapshotInput(input);
  return requireSnapshotElementByUid(getString(input, uidKey));
}

function requireSnapshotElementByUid(uid: string) {
  const element = uidMap.get(uid);
  if (!element || !document.contains(element)) {
    throw new Error(
      `No current page element found for UID ${uid}. Run take_snapshot again and use the new snapshotId.`,
    );
  }

  return element;
}

function getOptionalSnapshotTarget(input: unknown) {
  if (!hasString(input, "uid")) {
    return undefined;
  }

  const element = requireSnapshotElement(input);
  scrollIntoView(element);
  focusElement(element);
  return element;
}

function validateSnapshotInput(input: unknown) {
  const snapshotId = getString(input, "snapshotId", { optional: true });

  if (!currentSnapshotId || uidMap.size === 0) {
    throw new Error("Run take_snapshot before using element UIDs.");
  }

  if (!snapshotId) {
    throw new Error("Missing snapshotId. Run take_snapshot and pass the returned snapshotId with the UID.");
  }

  if (snapshotId !== currentSnapshotId) {
    throw new Error(
      `Stale snapshotId ${snapshotId}. Latest snapshotId is ${currentSnapshotId}. Run take_snapshot again before using UIDs.`,
    );
  }

  if (currentSnapshotUrl && currentSnapshotUrl !== location.href) {
    throw new Error("The page URL changed after the latest snapshot. Run take_snapshot again before using UIDs.");
  }
}

function getSnapshotState() {
  return {
    snapshotId: currentSnapshotId,
    snapshotUrl: currentSnapshotUrl,
    snapshotAgeMs: currentSnapshotCreatedAt ? Date.now() - currentSnapshotCreatedAt : undefined,
    page: {
      title: document.title,
      url: location.href,
    },
    focusedElement: describeFocusedElement(),
  };
}

function describeFocusedElement() {
  const active = document.activeElement;
  if (!active || active === document.body || active === document.documentElement) {
    return undefined;
  }

  return describeElement(active);
}

function describeElement(element: Element) {
  return {
    uid: findUidForElement(element),
    role: getElementRole(element),
    name: compactInlineText(getElementName(element)),
  };
}

function findUidForElement(element: Element) {
  for (const [uid, mappedElement] of uidMap) {
    if (mappedElement === element) {
      return uid;
    }
  }

  return undefined;
}

function getCenterPoint(element: Element) {
  const rect = element.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function scrollIntoView(element: Element) {
  element.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
}

function focusElement(element: Element) {
  if (element instanceof HTMLElement && typeof element.focus === "function") {
    element.focus({ preventScroll: true });
  }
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

function isActionableElement(element: Element) {
  return element.matches(
    "a[href], button, input, textarea, select, option, [role='button'], [role='link'], [role='checkbox'], [role='radio'], [role='textbox'], [contenteditable='true'], summary, label",
  );
}

function isSemanticElement(element: Element) {
  return element.matches(
    "main, nav, header, footer, section, article, aside, h1, h2, h3, h4, h5, h6, table, form, dialog, [role]",
  );
}

function isVisibleElement(element: Element) {
  if (!(element instanceof HTMLElement) && !(element instanceof SVGElement)) {
    return false;
  }

  const style = window.getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
    return false;
  }

  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getElementRole(element: Element) {
  const explicitRole = element.getAttribute("role");
  if (explicitRole) {
    return explicitRole;
  }

  const tagName = element.tagName.toLowerCase();
  if (tagName === "a" && element.hasAttribute("href")) {
    return "link";
  }

  if (tagName === "input") {
    return `input:${(element as HTMLInputElement).type || "text"}`;
  }

  return tagName;
}

function getElementName(element: Element) {
  const ariaLabel = element.getAttribute("aria-label");
  if (ariaLabel) {
    return ariaLabel;
  }

  const labelledBy = element.getAttribute("aria-labelledby");
  if (labelledBy) {
    const label = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.innerText)
      .filter(Boolean)
      .join(" ");
    if (label) {
      return label;
    }
  }

  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return element.placeholder || element.value || findLabelText(element) || element.name;
  }

  if (element instanceof HTMLImageElement) {
    return element.alt || element.title;
  }

  if (element instanceof HTMLSelectElement) {
    return element.value || findLabelText(element) || element.name;
  }

  return (element as HTMLElement).innerText || element.textContent || element.getAttribute("title") || "";
}

function findLabelText(element: HTMLElement) {
  if (element.id) {
    const label = document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(element.id)}"]`);
    if (label?.innerText.trim()) {
      return label.innerText.trim();
    }
  }

  return element.closest("label")?.textContent?.trim();
}

function getElementState(element: Element) {
  const states: string[] = [];

  if (element instanceof HTMLInputElement) {
    if (element.checked) {
      states.push("checked");
    }
    if (element.disabled) {
      states.push("disabled");
    }
  }

  if (element instanceof HTMLButtonElement && element.disabled) {
    states.push("disabled");
  }

  const ariaExpanded = element.getAttribute("aria-expanded");
  if (ariaExpanded) {
    states.push(`expanded=${ariaExpanded}`);
  }

  return states.length ? `[${states.join(", ")}]` : "";
}

function isContentEditable(element: Element): element is HTMLElement {
  return element instanceof HTMLElement && element.isContentEditable;
}

function compactInlineText(value: string) {
  return value.replace(/\s+/g, " ").trim().slice(0, 100);
}

function nextUid() {
  uidCounter += 1;
  return `e${uidCounter}`;
}

function createSnapshotId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

type ParsedKey = {
  key: string;
  code: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
};

function parseKeySpec(keySpec: string): ParsedKey {
  const parts = keySpec.split("+").map((part) => part.trim()).filter(Boolean);
  const key = parts.at(-1) ?? keySpec;
  const modifiers = new Set(parts.slice(0, -1).map((part) => part.toLowerCase()));

  return {
    key,
    code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
    ctrlKey: modifiers.has("control") || modifiers.has("ctrl"),
    shiftKey: modifiers.has("shift"),
    altKey: modifiers.has("alt"),
    metaKey: modifiers.has("meta") || modifiers.has("cmd") || modifiers.has("command"),
  };
}

function getString(
  input: unknown,
  key: string,
  options?: { optional?: boolean },
): string {
  const value = getObjectValue(input, key);
  if (typeof value === "string") {
    return value;
  }

  if (options?.optional) {
    return undefined as never;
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

function hasString(input: unknown, key: string) {
  return typeof getObjectValue(input, key) === "string";
}

function getArray(input: unknown, key: string): unknown[] {
  const value = getObjectValue(input, key);
  if (Array.isArray(value)) {
    return value;
  }

  throw new Error(`Missing array input: ${key}.`);
}

function getObjectValue(input: unknown, key: string) {
  return input && typeof input === "object"
    ? (input as Record<string, unknown>)[key]
    : undefined;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const overlayId = "agent-chrome-activity-overlay";
const overlayStyleId = "agent-chrome-activity-overlay-style";

function setAgentBrowserActivity(active: boolean) {
  if (!active) {
    document.getElementById(overlayId)?.remove();
    return;
  }

  ensureOverlayStyle();

  if (document.getElementById(overlayId)) {
    return;
  }

  const overlay = document.createElement("div");
  overlay.id = overlayId;
  document.documentElement.append(overlay);
}

function ensureOverlayStyle() {
  if (document.getElementById(overlayStyleId)) {
    return;
  }

  const style = document.createElement("style");
  style.id = overlayStyleId;
  style.textContent = `
    #${overlayId} {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      pointer-events: none;
      border: 3px solid transparent;
      background:
        linear-gradient(90deg, #1d4ed8, #06b6d4, #22c55e, #f59e0b, #1d4ed8) border-box;
      background-size: 300% 300%;
      -webkit-mask:
        linear-gradient(#000 0 0) padding-box,
        linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask-composite: exclude;
      animation: agent-chrome-border-shimmer 2.2s linear infinite;
    }

    @keyframes agent-chrome-border-shimmer {
      from { background-position: 0% 50%; }
      to { background-position: 300% 50%; }
    }
  `;
  document.documentElement.append(style);
}
