import {
  getToolName,
  isReasoningUIPart,
  isToolUIPart,
  type FileUIPart,
  type UIMessage,
  type UIMessagePart,
} from "ai";
import {
  Ban,
  CheckCircle2,
  Clock3,
  Wrench,
  XCircle,
} from "lucide-react";
import { Streamdown } from "streamdown";
import {
  Attachment,
  AttachmentInfo,
  AttachmentPreview,
  Attachments,
  type AttachmentData,
} from "@/components/ai-elements/attachments";
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
} from "@/components/ai-elements/chain-of-thought";
import {
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  ConfirmationTitle,
} from "@/components/ai-elements/confirmation";
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from "@/components/ai-elements/reasoning";
import { Tool, ToolContent, ToolHeader } from "@/components/ai-elements/tool";
import { agentToolMetadata } from "@4gent/shared";
import { cn } from "@/lib/utils";

type TextRenderPart = {
  key: string;
  text: string;
};

const dangerousToolLabels: Record<string, string> = {
  openUrlOrNavigate: "Open a browser URL",
  copyToClipboard: "Copy text to clipboard",
  proposeMemoryUpdate: "Update local memory",
  createImage: "Create an image",
  createVideo: "Create a video",
};

const readOnlyToolNames = new Set([
  "getCurrentBrowserContext",
  "summarizeCurrentPageContext",
  "searchOpenTabs",
  "readMemory",
]);

export function MessageBubble({
  message,
  isLastMessage,
  isStreaming,
  onToolApproval,
}: {
  message: UIMessage;
  isLastMessage: boolean;
  isStreaming: boolean;
  onToolApproval: (id: string, approved: boolean, reason?: string) => void;
}) {
  const isUser = message.role === "user";

  return (
    <article
      className={cn(
        "flex w-full",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "max-w-[92%] rounded-lg px-3 py-2 text-sm leading-6",
          isUser
            ? "bg-primary text-primary-foreground"
            : "border bg-card text-card-foreground",
        )}
      >
        <MessageParts
          message={message}
          isLastMessage={isLastMessage}
          isStreaming={isStreaming}
          onToolApproval={onToolApproval}
        />
      </div>
    </article>
  );
}

function MessageParts({
  message,
  isLastMessage,
  isStreaming,
  onToolApproval,
}: {
  message: UIMessage;
  isLastMessage: boolean;
  isStreaming: boolean;
  onToolApproval: (id: string, approved: boolean, reason?: string) => void;
}) {
  const rendered = collectMessageParts(message, isLastMessage, isStreaming);

  return (
    <>
      <ReasoningBlock
        text={rendered.reasoningText}
        isStreaming={rendered.isReasoningStreaming}
      />

      <AttachmentPartView files={rendered.files} isUser={message.role === "user"} />

      {rendered.textParts.map((part) => (
        <TextPartView key={part.key} text={part.text} isUser={message.role === "user"} />
      ))}

      {message.role === "assistant" && rendered.toolParts.length > 1 ? (
        <ToolActivityTrace toolParts={rendered.toolParts} />
      ) : null}

      {rendered.toolParts.map((part, index) => (
        <ToolPartView
          key={`${part.type}-${"toolCallId" in part ? part.toolCallId : index}`}
          part={part}
          onToolApproval={onToolApproval}
        />
      ))}
    </>
  );
}

function ReasoningBlock({
  text,
  isStreaming,
}: {
  text: string;
  isStreaming: boolean;
}) {
  if (!text.trim()) {
    return null;
  }

  return (
    <Reasoning className="mb-2 w-full" isStreaming={isStreaming}>
      <ReasoningTrigger />
      <ReasoningContent className="rounded-md bg-muted/50 p-2 text-xs leading-5">
        {text}
      </ReasoningContent>
    </Reasoning>
  );
}

function TextPartView({ text, isUser }: { text: string; isUser: boolean }) {
  if (!text.trim()) {
    return null;
  }

  if (isUser) {
    return <p className="whitespace-pre-wrap break-words">{text}</p>;
  }

  return (
    <div className="ai-markdown prose prose-sm max-w-none">
      <Streamdown
        mode="streaming"
        parseIncompleteMarkdown
        controls={{
          table: {
            copy: true,
            download: true,
            fullscreen: true,
          },
          code: {
            copy: true,
            download: true,
          },
        }}
        linkSafety={{
          enabled: true,
        }}
      >
        {text}
      </Streamdown>
    </div>
  );
}

function AttachmentPartView({
  files,
  isUser,
}: {
  files: FileUIPart[];
  isUser: boolean;
}) {
  if (files.length === 0) {
    return null;
  }

  const imageFiles = files.filter((file) => file.mediaType?.startsWith("image/"));
  const documentFiles = files.filter(
    (file) => !file.mediaType?.startsWith("image/"),
  );

  return (
    <div className={cn("mt-2 space-y-2", isUser && "text-primary-foreground")}>
      {imageFiles.length > 0 ? (
        <Attachments variant="grid" className={cn(!isUser && "ml-0")}>
          {imageFiles.map((file, index) => (
            <Attachment
              key={`${file.filename ?? "image"}-${index}`}
              data={toAttachmentData(file, index)}
            >
              <AttachmentPreview />
            </Attachment>
          ))}
        </Attachments>
      ) : null}
      {documentFiles.length > 0 ? (
        <Attachments variant="list">
          {documentFiles.map((file, index) => (
            <Attachment
              key={`${file.filename ?? "file"}-${index}`}
              data={toAttachmentData(file, imageFiles.length + index)}
            >
              <AttachmentPreview />
              <AttachmentInfo showMediaType />
            </Attachment>
          ))}
        </Attachments>
      ) : null}
    </div>
  );
}

function ToolPartView({
  part,
  onToolApproval,
}: {
  part: UIMessagePart<any, any>;
  onToolApproval: (id: string, approved: boolean, reason?: string) => void;
}) {
  if (!isToolUIPart(part)) {
    return null;
  }

  const toolName = getToolName(part);
  const label = getToolLabel(toolName);

  if (part.state === "approval-requested") {
    return (
      <ToolApprovalCard
        part={part}
        label={label}
        onToolApproval={onToolApproval}
      />
    );
  }

  if (part.state === "output-available" && readOnlyToolNames.has(toolName)) {
    return null;
  }

  return (
    <Tool
      className="mt-2 mb-0 overflow-hidden rounded-md bg-background/70"
      defaultOpen={part.state === "output-error" || part.state === "output-denied"}
    >
      <ToolHeader
        type={part.type as any}
        state={part.state as any}
        title={label}
        className="px-2 py-2 text-xs"
      />
      <ToolContent className="space-y-2 px-3 py-2">
        <p
          className={cn(
            "text-xs leading-5 text-muted-foreground",
            part.state === "output-error" && "text-destructive",
          )}
        >
          {getToolStatusMessage(toolName, part)}
        </p>
      </ToolContent>
    </Tool>
  );
}

function ToolApprovalCard({
  part,
  label,
  onToolApproval,
}: {
  part: UIMessagePart<any, any>;
  label: string;
  onToolApproval: (id: string, approved: boolean, reason?: string) => void;
}) {
  if (!isToolUIPart(part) || part.state !== "approval-requested") {
    return null;
  }

  const toolName = getToolName(part);

  return (
    <Confirmation
      approval={part.approval}
      state={part.state}
      className="mt-2 rounded-md bg-background/70 px-3 py-2"
    >
      <ConfirmationTitle className="font-medium text-foreground">
        {label}
      </ConfirmationTitle>
      <ConfirmationRequest>
        <p className="text-xs leading-5 text-muted-foreground">
          {getApprovalSentence(toolName)}
        </p>
      </ConfirmationRequest>
      <ConfirmationAccepted>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <CheckCircle2 className="size-3.5" />
          Approved.
        </div>
      </ConfirmationAccepted>
      <ConfirmationRejected>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Ban className="size-3.5" />
          Denied.
        </div>
      </ConfirmationRejected>
      <ConfirmationActions>
        <ConfirmationAction
          variant="outline"
          className="h-7 px-2 text-xs"
          onClick={() => onToolApproval(part.approval.id, false, "Denied by user.")}
        >
          Deny
        </ConfirmationAction>
        <ConfirmationAction
          className="h-7 px-2 text-xs"
          onClick={() => onToolApproval(part.approval.id, true)}
        >
          Approve
        </ConfirmationAction>
      </ConfirmationActions>
    </Confirmation>
  );
}

function ToolActivityTrace({
  toolParts,
}: {
  toolParts: UIMessagePart<any, any>[];
}) {
  return (
    <ChainOfThought className="mt-2 rounded-md border bg-background/70 p-2">
      <ChainOfThoughtHeader>Activity</ChainOfThoughtHeader>
      <ChainOfThoughtContent>
        {toolParts.filter(isToolUIPart).map((part, index) => {
          const toolName = getToolName(part);
          const state = getActivityState(part.state);

          return (
            <ChainOfThoughtStep
              key={`${part.type}-${part.toolCallId ?? index}`}
              icon={getActivityIcon(part.state)}
              label={getToolLabel(toolName)}
              description={formatToolState(part.state)}
              status={state}
            />
          );
        })}
      </ChainOfThoughtContent>
    </ChainOfThought>
  );
}

function collectMessageParts(
  message: UIMessage,
  isLastMessage: boolean,
  isStreaming: boolean,
) {
  const reasoningParts: string[] = [];
  const textParts: TextRenderPart[] = [];
  const files: FileUIPart[] = [];
  const toolParts: UIMessagePart<any, any>[] = [];
  let lastTextHasOpenThink = false;

  message.parts.forEach((part, index) => {
    if (isReasoningUIPart(part)) {
      if (part.text.trim()) {
        reasoningParts.push(part.text);
      }
      return;
    }

    if (part.type === "file") {
      files.push(part);
      return;
    }

    if (part.type === "text") {
      if (message.role !== "assistant") {
        textParts.push({ key: `text-${index}`, text: part.text });
        return;
      }

      const split = splitThinkBlocks(part.text);
      reasoningParts.push(...split.reasoning);
      lastTextHasOpenThink = index === message.parts.length - 1 && split.hasOpenThink;
      split.visible.forEach((text, visibleIndex) => {
        textParts.push({
          key: `text-${index}-${visibleIndex}`,
          text,
        });
      });
      return;
    }

    if (isToolUIPart(part)) {
      toolParts.push(part);
    }
  });

  const lastPart = message.parts.at(-1);
  const isReasoningStreaming =
    isLastMessage &&
    isStreaming &&
    (Boolean(lastPart && isReasoningUIPart(lastPart)) || lastTextHasOpenThink);

  return {
    reasoningText: reasoningParts.map((part) => part.trim()).filter(Boolean).join("\n\n"),
    textParts,
    files,
    toolParts,
    isReasoningStreaming,
  };
}

function splitThinkBlocks(text: string) {
  const visible: string[] = [];
  const reasoning: string[] = [];
  const lowerText = text.toLowerCase();
  let cursor = 0;
  let hasOpenThink = false;

  while (cursor < text.length) {
    const start = lowerText.indexOf("<think>", cursor);

    if (start === -1) {
      visible.push(text.slice(cursor));
      break;
    }

    visible.push(text.slice(cursor, start));
    const contentStart = start + "<think>".length;
    const end = lowerText.indexOf("</think>", contentStart);

    if (end === -1) {
      reasoning.push(text.slice(contentStart));
      hasOpenThink = true;
      break;
    }

    reasoning.push(text.slice(contentStart, end));
    cursor = end + "</think>".length;
  }

  return {
    visible: visible.filter((part) => part.trim()),
    reasoning: reasoning.filter((part) => part.trim()),
    hasOpenThink,
  };
}

function toAttachmentData(file: FileUIPart, index: number): AttachmentData {
  return {
    ...file,
    id: `${file.filename ?? "file"}-${index}`,
  };
}

function getToolLabel(toolName: string) {
  return (
    dangerousToolLabels[toolName] ??
    agentToolMetadata.find((tool) => tool.name === toolName)?.label ??
    toolName.replace(/([a-z])([A-Z])/g, "$1 $2")
  );
}

function getApprovalSentence(toolName: string) {
  switch (toolName) {
    case "openUrlOrNavigate":
      return "Approve opening a browser URL.";
    case "copyToClipboard":
      return "Approve copying text to your clipboard.";
    case "proposeMemoryUpdate":
      return "Approve updating local personalization memory.";
    case "createImage":
      return "Approve creating an image from this request.";
    case "createVideo":
      return "Approve creating a video from this request.";
    default:
      return "Approve this tool action.";
  }
}

function getToolStatusMessage(toolName: string, part: UIMessagePart<any, any>) {
  if (!isToolUIPart(part)) {
    return "Tool activity updated.";
  }

  switch (part.state) {
    case "input-streaming":
      return "Preparing tool call.";
    case "input-available":
      return "Tool is running.";
    case "approval-responded":
      return part.approval.approved ? "Approved. Continuing." : "Denied.";
    case "output-available":
      return toolName === "proposeMemoryUpdate"
        ? "Memory updated locally."
        : "Tool completed.";
    case "output-denied":
      return part.approval.reason ?? "Tool execution denied.";
    case "output-error":
      return compactError(part.errorText ?? "Tool failed.");
    default:
      return formatToolState(part.state);
  }
}

function getActivityState(state: string) {
  if (state === "output-error") {
    return "error";
  }

  if (state === "output-denied") {
    return "denied";
  }

  if (
    state === "input-streaming" ||
    state === "input-available" ||
    state === "approval-requested"
  ) {
    return "active";
  }

  return "complete";
}

function getActivityIcon(state: string) {
  if (state === "output-error") {
    return XCircle;
  }

  if (state === "output-denied") {
    return Ban;
  }

  if (
    state === "input-streaming" ||
    state === "input-available" ||
    state === "approval-requested"
  ) {
    return Clock3;
  }

  if (state === "output-available" || state === "approval-responded") {
    return CheckCircle2;
  }

  return Wrench;
}

function formatToolState(state: string) {
  return state.replace(/-/g, " ");
}

function compactError(message: string) {
  return message.length > 220 ? `${message.slice(0, 220)}...` : message;
}
