import {
  getToolName,
  isToolUIPart,
  type UIMessage,
  type UIMessagePart,
} from "ai";
import type { ChatSession } from "@/hooks/useSidebarChat";

const MAX_STORED_MESSAGES = 30;
const MAX_STORED_SESSIONS = 20;
const MAX_ASSISTANT_TEXT = 20_000;
const MAX_USER_TEXT = 8_000;
const MAX_SAFE_TOOL_OUTPUT = 500;
const MAX_ERROR_TEXT = 800;
const noInputToolNames = new Set([
  "getCurrentBrowserContext",
  "summarizeCurrentPageContext",
  "readMemory",
  "list_pages",
]);

export function sanitizeMessagesForStorage(messages: UIMessage[]): UIMessage[] {
  return messages.slice(-MAX_STORED_MESSAGES).map((message) => ({
    ...message,
    parts: message.parts
      .map((part) => sanitizePartForStorage(part, message.role))
      .filter((part): part is UIMessagePart<any, any> => Boolean(part)),
  }));
}

export function sanitizeSessionForStorage(session: ChatSession): ChatSession {
  return {
    ...session,
    messages: sanitizeMessagesForStorage(session.messages),
  };
}

export function sanitizeSessionsForStorage(sessions: ChatSession[]): ChatSession[] {
  return sessions.slice(0, MAX_STORED_SESSIONS).map(sanitizeSessionForStorage);
}

export function sanitizeMessagesForRequest(messages: UIMessage[]): UIMessage[] {
  const lastMessageIndex = messages.length - 1;

  return messages
    .map((message, index) => {
      const keepCurrentToolTurn =
        index === lastMessageIndex && message.role === "assistant";

      return {
        ...message,
        parts: message.parts
          .map((part) => sanitizePartForRequest(part, keepCurrentToolTurn))
          .filter((part): part is UIMessagePart<any, any> => Boolean(part)),
      };
    })
    .filter((message) => message.role === "user" || message.parts.length > 0);
}

function sanitizePartForStorage(
  part: UIMessagePart<any, any>,
  role: UIMessage["role"],
): UIMessagePart<any, any> | undefined {
  if (part.type === "reasoning") {
    return undefined;
  }

  if (part.type === "text") {
    return {
      ...part,
      text: truncateText(
        part.text,
        role === "assistant" ? MAX_ASSISTANT_TEXT : MAX_USER_TEXT,
      ),
    };
  }

  if (part.type === "file") {
    const { url, ...filePart } = part;

    return url?.startsWith("data:")
      ? ({ ...filePart, url: "" } as UIMessagePart<any, any>)
      : part;
  }

  if (isToolUIPart(part)) {
    const sanitizedPart = { ...part } as Record<string, unknown>;
    delete sanitizedPart.input;

    if ("output" in sanitizedPart) {
      const output = sanitizedPart.output;
      if (typeof output === "string" && output.length <= MAX_SAFE_TOOL_OUTPUT) {
        sanitizedPart.output = output;
      } else {
        delete sanitizedPart.output;
      }
    }

    if (typeof sanitizedPart.errorText === "string") {
      sanitizedPart.errorText = truncateText(sanitizedPart.errorText, MAX_ERROR_TEXT);
    }

    return sanitizedPart as UIMessagePart<any, any>;
  }

  return part;
}

function sanitizePartForRequest(
  part: UIMessagePart<any, any>,
  keepCurrentToolTurn: boolean,
): UIMessagePart<any, any> | undefined {
  if (!isToolUIPart(part)) {
    return part;
  }

  if (!keepCurrentToolTurn) {
    return undefined;
  }

  const sanitizedPart = { ...part } as Record<string, unknown>;
  const toolName = getToolName(part);

  if (sanitizedPart.input === undefined) {
    if (!noInputToolNames.has(toolName)) {
      return undefined;
    }

    sanitizedPart.input = {};
  }

  return sanitizedPart as UIMessagePart<any, any>;
}

function truncateText(text: string, maxLength: number) {
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}
