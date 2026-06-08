import type {
  BrowserContextPayload,
  ChromeAgentToolName,
  ChromeToolApprovalMode,
  ContextPreference,
} from "@agent-chrome/shared";

export type RuntimeRequest =
  | {
      type: "GET_ACTIVE_TAB_CONTEXT";
      preference?: ContextPreference;
    }
  | {
      type: "EXECUTE_CHROME_AGENT_TOOL";
      toolName: ChromeAgentToolName;
      toolCallId: string;
      input: unknown;
      approvalMode: ChromeToolApprovalMode;
      followAgentTab?: boolean;
    }
  | {
      type: "SET_CHROME_AGENT_ACTIVITY";
      active: boolean;
    };

export type RuntimeResponse =
  | {
      ok: true;
      context: BrowserContextPayload;
    }
  | {
      ok: true;
      result: ChromeAgentToolResult;
    }
  | {
      ok: true;
      active: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export type PageContextRequest =
  | {
      type: "READ_PAGE_CONTEXT";
    }
  | {
      type: "EXECUTE_CHROME_CONTENT_TOOL";
      toolName: ChromeAgentToolName;
      input: unknown;
    }
  | {
      type: "SET_AGENT_BROWSER_ACTIVITY";
      active: boolean;
    };

export type PageContextResponse = {
  selection?: string;
  pageText?: string;
};

export type ChromeAgentToolResult = {
  ok: boolean;
  toolName: ChromeAgentToolName;
  status: "completed" | "denied" | "failed" | "unsupported";
  message: string;
  data?: unknown;
};

export type ChromeContentToolResponse =
  | {
      ok: true;
      result: ChromeAgentToolResult;
    }
  | {
      ok: false;
      error: string;
    };

export async function getActiveTabContext(preference: ContextPreference) {
  const response = await chrome.runtime.sendMessage<RuntimeRequest, RuntimeResponse>({
    type: "GET_ACTIVE_TAB_CONTEXT",
    preference,
  });

  if (!response.ok) {
    throw new Error(response.error);
  }

  if (!("context" in response)) {
    throw new Error("Active tab context did not return a context payload.");
  }

  return response.context;
}

export async function executeChromeAgentTool({
  toolName,
  toolCallId,
  input,
  approvalMode,
  followAgentTab,
}: {
  toolName: ChromeAgentToolName;
  toolCallId: string;
  input: unknown;
  approvalMode: ChromeToolApprovalMode;
  followAgentTab?: boolean;
}) {
  const response = await chrome.runtime.sendMessage<RuntimeRequest, RuntimeResponse>({
    type: "EXECUTE_CHROME_AGENT_TOOL",
    toolName,
    toolCallId,
    input,
    approvalMode,
    followAgentTab,
  });

  if (!response.ok) {
    throw new Error(response.error);
  }

  if (!("result" in response)) {
    throw new Error("Chrome tool did not return a result.");
  }

  return response.result;
}

export async function setChromeAgentActivity(active: boolean) {
  const response = await chrome.runtime.sendMessage<RuntimeRequest, RuntimeResponse>({
    type: "SET_CHROME_AGENT_ACTIVITY",
    active,
  });

  if (!response.ok) {
    throw new Error(response.error);
  }

  if (!("active" in response)) {
    throw new Error("Chrome activity request did not return activity state.");
  }

  return response.active;
}
