import {
  getQuickAction,
  agentToolMetadata,
  hasUsableContext,
  hasUsableMemory,
  type BrowserContextPayload,
  type CurrentDateTime,
  type PersonalizationMemory,
  type QuickActionId,
} from "@agent-chrome/shared";
import { agentSkills } from "./skills";

function formatContext(context?: BrowserContextPayload) {
  if (!hasUsableContext(context)) {
    return "No browser context was provided for this request.";
  }

  const lines = ["Browser context provided by the Chrome side panel:"];

  if (context?.tab) {
    lines.push(`- Tab title: ${context.tab.title ?? "unknown"}`);
    lines.push(`- Tab URL: ${context.tab.url ?? "unknown"}`);
  }

  if (context?.tabs?.length) {
    lines.push("");
    lines.push("Open browser tabs:");
    context.tabs.slice(0, 30).forEach((tab, index) => {
      lines.push(
        `${index + 1}. ${tab.title ?? "Untitled"} - ${tab.url ?? "unknown URL"}`,
      );
    });
  }

  if (context?.selection?.text) {
    lines.push("");
    lines.push("Selected text:");
    lines.push(context.selection.text);
  }

  if (context?.pageExcerpt?.text) {
    lines.push("");
    lines.push(
      `Page excerpt (${context.pageExcerpt.strategy}${
        context.pageExcerpt.truncated ? ", truncated" : ""
      }):`,
    );
    lines.push(context.pageExcerpt.text);
  }

  return lines.join("\n");
}

export function buildSystemPrompt({
  context,
  currentDateTime,
  memory,
  quickActionId,
  toolsEnabled = true,
  chromeToolsRequested = false,
  chromeToolsAvailable = false,
  chromeToolWorkflowPreferred = false,
}: {
  context?: BrowserContextPayload;
  currentDateTime?: CurrentDateTime;
  memory?: PersonalizationMemory;
  quickActionId?: QuickActionId;
  toolsEnabled?: boolean;
  chromeToolsRequested?: boolean;
  chromeToolsAvailable?: boolean;
  chromeToolWorkflowPreferred?: boolean;
}) {
  const quickAction = getQuickAction(quickActionId);
  const effectiveDateTime = currentDateTime ?? getCurrentDateTime();
  const toolHintLines = toolsEnabled
    ? [
        "The user may start a message with a slash command. Treat slash commands as tool intent hints:",
        ...agentToolMetadata.flatMap((tool) =>
          "command" in tool
            ? [`- ${tool.command}: ${tool.label} (${tool.name})`]
            : [],
        ),
      ]
    : [];
  const chromeToolLines = formatChromeToolInstructions({
    chromeToolsRequested,
    chromeToolsAvailable,
    chromeToolWorkflowPreferred,
  });
  const skillLines = toolsEnabled ? formatSkillInstructions(chromeToolsAvailable) : [];

  return [
    "You are Agent Chrome v4, branded as 4gent in this release, running inside a Chrome side panel.",
    "Be direct, practical, and accurate.",
    "Current date/time for this request:",
    JSON.stringify(effectiveDateTime, null, 2),
    "Use the current date/time above for all relative date or time questions. Do not guess the current date from model knowledge.",
    "Use browser context only when it is provided and relevant.",
    "If browser context is missing, say what you need instead of pretending you can see the page.",
    ...toolHintLines,
    ...skillLines,
    ...chromeToolLines,
    quickAction ? `Current quick action: ${quickAction.prompt}` : undefined,
    "",
    formatContext(context),
    "",
    formatMemory(memory),
  ]
    .filter(Boolean)
    .join("\n");
}

function formatSkillInstructions(chromeToolsAvailable: boolean) {
  const lines = [
    "Agent skills are available. Use loadSkill when the request would benefit from specialized workflow instructions.",
    "Available skills:",
    ...agentSkills.map((skill) => `- ${skill.name}: ${skill.description}`),
  ];

  if (chromeToolsAvailable) {
    lines.push(
      "Before using Chrome browser-control tools for a browser task, call loadSkill with name \"browser-control\" once for this request.",
    );
  }

  return lines;
}

function getCurrentDateTime(): CurrentDateTime {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");

  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    weekday: new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(now),
  };
}

function formatChromeToolInstructions({
  chromeToolsRequested,
  chromeToolsAvailable,
  chromeToolWorkflowPreferred,
}: {
  chromeToolsRequested: boolean;
  chromeToolsAvailable: boolean;
  chromeToolWorkflowPreferred: boolean;
}) {
  if (chromeToolsRequested && !chromeToolsAvailable) {
    return [
      "The user requested browser control, but Chrome tools are disabled or unavailable for this request.",
      "Do not claim that you can inspect, click, navigate, fill, screenshot, or otherwise control the browser.",
      "Tell the user to enable Chrome tools in Settings > Tools, then continue with any help you can provide without browser control.",
    ];
  }

  if (!chromeToolsAvailable) {
    return [
      "Chrome browser-control tools are unavailable for this request.",
      "Do not claim that you can inspect, click, navigate, fill, screenshot, or otherwise control the browser.",
    ];
  }

  if (chromeToolWorkflowPreferred) {
    return [
      "The user used /chrome, which means they prefer a browser-control workflow for this request.",
      ...chromeToolOperatingRules(),
    ];
  }

  return [
    "Chrome browser-control tools are available for this request.",
    "You may choose to use them when they are helpful; the user does not need to type /chrome for you to use available Chrome tools.",
    ...chromeToolOperatingRules(),
  ];
}

function chromeToolOperatingRules() {
  return [
    "Use an observe-act-verify workflow: observe the target page, perform the smallest useful browser action, then verify the page state before answering.",
    "These Chrome tools control the user's real browser profile. Use them deliberately; do not call tools just to look busy.",
    "When the target tab is unclear, call list_pages first, then select_page the correct pageId before using page tools.",
    "Prefer openAndSnapshot, clickAndSnapshot, and fillAndSnapshot when the next step depends on page state because they verify after acting.",
    "When opening a new destination, use new_page or navigate_page, wait for completion, then call take_snapshot before interacting with elements.",
    "For element actions, call take_snapshot first and use only UIDs from the latest snapshot. Pass the returned snapshotId with every UID-based action. Never invent, reuse stale, or guess UIDs.",
    "If a tool says the snapshotId is stale, the page changed, or the UID is missing, recover by calling take_snapshot again before the next element action.",
    "Prefer UID-based click, fill, hover, and drag. Use click_at only when a UID action is impossible.",
    "Use fill for inputs and textareas. Use press_key only for keyboard shortcuts, submit keys, or when fill is not appropriate.",
    "Before press_key or type_text, make sure the selected page has focus. If targeting an element, pass both snapshotId and uid so the tool can focus it first.",
    "Use wait_for only for short, exact visible text that should appear after a specific action or navigation. Do not wait for guessed URLs, broad concepts, or random page labels.",
    "If wait_for times out, do not repeat the same wait blindly. Take a fresh snapshot or explain the blocker.",
    "If a Chrome tool returns unsupported or failed, do not pretend it worked. Recover with another suitable observation or tell the user what blocked browser control.",
    "When you have completed the browser-control work, give the user a concise final answer with what you observed or changed.",
  ];
}

function formatMemory(memory?: PersonalizationMemory) {
  if (!hasUsableMemory(memory)) {
    return [
      "No user personalization memory was provided for this request.",
      "If the user shares stable future-use preferences, identity/work style, recurring projects, durable facts, instructions, or corrections, use createMemory after approval. Do not store one-off tasks, secrets, credentials, or raw pasted content.",
    ].join("\n");
  }

  const usableMemory = memory!;
  if (usableMemory.provider === "supermemory") {
    const lines = [
      "User personalization memory provider: Supermemory.",
      "Use Supermemory tools to recall relevant long-term memory and to save durable memories when the user asks or shares reusable preferences/facts.",
      "Do not reveal memory contents unless the user asks.",
      `Supermemory container tag: ${usableMemory.supermemory.containerTag}`,
    ];

    appendLocalMemoryLines(lines, usableMemory, "Local seed memory:");
    return lines.join("\n");
  }

  const lines = [
    "User personalization memory provider: agent-chrome-mem.",
    "Treat this memory as durable personalization, similar to a second instruction layer for the user.",
    "Use it silently to adapt answers across sessions. Do not reveal memory contents unless the user asks.",
    "When the user shares a stable preference, recurring project, personal fact, work style, instruction, or correction that will matter in future conversations, proactively use createMemory. Do not wait for /memory or /remember.",
    "Use readMemory before updateMemory, deleteMemory, or mergeMemories unless the relevant memory ID is already visible in the current tool output.",
    "Use updateMemory when a record is partially wrong or needs refinement, deleteMemory when it is stale/sensitive/no longer useful, and mergeMemories when several records duplicate or conflict.",
    "Only remember durable information. Do not store one-off requests, temporary facts, secrets, credentials, raw pasted content, or sensitive data unless the user explicitly asks.",
  ];

  appendLocalMemoryLines(lines, usableMemory);

  return lines.join("\n");
}

function appendLocalMemoryLines(
  lines: string[],
  usableMemory: PersonalizationMemory,
  heading?: string,
) {
  if (
    heading &&
    (usableMemory.profile.trim() ||
      usableMemory.preferences.length > 0 ||
      usableMemory.facts.length > 0)
  ) {
    lines.push("");
    lines.push(heading);
  }

  if (usableMemory.profile.trim()) {
    if (usableMemory.entries.length === 0) {
      lines.push("");
      lines.push("Profile:");
      lines.push(usableMemory.profile.trim());
    }
  }

  if (usableMemory.entries.length > 0) {
    lines.push("");
    lines.push("Memory records:");
    usableMemory.entries.forEach((entry) => {
      if (entry.status === "archived") {
        return;
      }

      const label = formatMemoryKind(entry.kind);
      const tags = entry.tags.length ? ` tags=${entry.tags.join(",")}` : "";
      lines.push(`- ${entry.id} [${label}${tags}]: ${entry.text}`);
    });
    return;
  }

  if (usableMemory.preferences.length > 0) {
    lines.push("");
    lines.push("Preferences:");
    usableMemory.preferences.forEach((preference) => {
      lines.push(`- ${preference}`);
    });
  }

  if (usableMemory.facts.length > 0) {
    lines.push("");
    lines.push("Facts:");
    usableMemory.facts.forEach((fact) => {
      lines.push(`- ${fact}`);
    });
  }
}

function formatMemoryKind(kind: PersonalizationMemory["entries"][number]["kind"]) {
  switch (kind) {
    case "profile":
      return "Profile";
    case "preference":
      return "Preference";
    case "instruction":
      return "Instruction";
    case "project":
      return "Project";
    case "fact":
    default:
      return "Fact";
  }
}
