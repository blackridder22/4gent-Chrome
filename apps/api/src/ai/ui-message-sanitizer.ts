import {
  getToolName,
  isToolUIPart,
  type UIMessage,
  type UIMessagePart,
} from "ai";

const noInputToolNames = new Set([
  "getCurrentBrowserContext",
  "summarizeCurrentPageContext",
  "readMemory",
  "list_pages",
]);

export function sanitizeMessagesForAgentRequest(
  messages: UIMessage[],
): UIMessage[] {
  const lastMessageIndex = messages.length - 1;

  return messages
    .map((message, index) => {
      const keepCurrentToolTurn =
        index === lastMessageIndex && message.role === "assistant";

      return {
        ...message,
        parts: message.parts
          .map((part) => sanitizePartForAgentRequest(part, keepCurrentToolTurn))
          .filter((part): part is UIMessagePart<any, any> => Boolean(part)),
      };
    })
    .filter((message) => message.role === "user" || message.parts.length > 0);
}

function sanitizePartForAgentRequest(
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
