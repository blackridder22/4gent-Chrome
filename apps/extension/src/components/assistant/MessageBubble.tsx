import {
  getToolName,
  isReasoningUIPart,
  isToolUIPart,
  type FileUIPart,
  type UIMessage,
  type UIMessagePart,
} from "ai";
import { useState, type ReactNode } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Pencil,
  Wrench,
  X,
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
import {
  agentToolMetadata,
  chromeAgentToolMetadata,
  isChromeAgentToolName,
  supermemoryAgentToolMetadata,
} from "@agent-chrome/shared";
import { cn } from "@/lib/utils";

type TextRenderPart = {
  key: string;
  text: string;
};

const dangerousToolLabels: Record<string, string> = {
  openUrlOrNavigate: "Open a browser URL",
  copyToClipboard: "Copy text to clipboard",
  createMemory: "Create local memory",
  updateMemory: "Edit local memory",
  deleteMemory: "Delete local memory",
  mergeMemories: "Merge local memories",
  addMemory: "Save memory",
  createImage: "Create an image",
  createVideo: "Create a video",
};

const readOnlyToolNames = new Set([
  "getCurrentBrowserContext",
  "summarizeCurrentPageContext",
  "searchOpenTabs",
  "readMemory",
  "searchMemories",
  "getProfile",
  "loadSkill",
  "take_snapshot",
  "list_pages",
  "wait_for",
]);

export function MessageBubble({
  message,
  isLastMessage,
  isStreaming,
  canBranch,
  onToolApproval,
  onBranchMessage,
}: {
  message: UIMessage;
  isLastMessage: boolean;
  isStreaming: boolean;
  canBranch: boolean;
  onToolApproval: (id: string, approved: boolean, reason?: string) => void;
  onBranchMessage: (messageId: string, text: string) => void;
}) {
  const isUser = message.role === "user";
  const markdownText = messageToMarkdown(message);
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(markdownText);

  const copyMessage = async () => {
    if (!markdownText.trim()) {
      return;
    }

    await copyText(markdownText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <article
      className={cn(
        "flex w-full",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "max-w-[92%] rounded-[var(--surface-radius)] px-3 py-2 text-sm leading-6",
          isUser ? "message-user" : "message-assistant text-card-foreground",
        )}
      >
        <div
          className={cn(
            "mb-1 flex items-center gap-1",
            isUser ? "justify-end" : "justify-start",
          )}
        >
          {markdownText.trim() ? (
            <MessageIconButton
              label={copied ? "Copied" : "Copy markdown"}
              onClick={() => void copyMessage()}
            >
              {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
            </MessageIconButton>
          ) : null}
          {isUser && canBranch ? (
            <MessageIconButton
              label="Edit and branch"
              onClick={() => {
                setEditText(markdownText);
                setIsEditing(true);
              }}
            >
              <Pencil className="size-3" />
            </MessageIconButton>
          ) : null}
        </div>
        {isEditing ? (
          <EditMessageForm
            text={editText}
            onTextChange={setEditText}
            onCancel={() => setIsEditing(false)}
            onSubmit={() => {
              if (editText.trim()) {
                onBranchMessage(message.id, editText);
                setIsEditing(false);
              }
            }}
          />
        ) : (
          <MessageParts
            message={message}
            isLastMessage={isLastMessage}
            isStreaming={isStreaming}
            onToolApproval={onToolApproval}
          />
        )}
      </div>
    </article>
  );
}

function MessageIconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="inline-flex size-6 items-center justify-center rounded-[var(--control-radius)] text-current opacity-65 transition hover:bg-background/20 hover:opacity-100"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function EditMessageForm({
  text,
  onTextChange,
  onCancel,
  onSubmit,
}: {
  text: string;
  onTextChange: (text: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        className="max-h-48 min-h-24 resize-y rounded-[var(--control-radius)] border bg-card px-2 py-1.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      />
      <div className="flex justify-end gap-1">
        <button
          type="button"
          className="inline-flex h-7 items-center gap-1 rounded-[var(--control-radius)] border bg-card px-2 text-xs text-foreground shadow-[var(--shadow-control-muted)]"
          onClick={onCancel}
        >
          <X className="size-3" />
          Cancel
        </button>
        <button
          type="button"
          className="inline-flex h-7 items-center gap-1 rounded-[var(--control-radius)] bg-primary px-2 text-xs text-primary-foreground shadow-[var(--shadow-control)]"
          onClick={onSubmit}
        >
          <Check className="size-3" />
          Branch
        </button>
      </div>
    </div>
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
      {message.role === "assistant" ? (
        <AssistantActivityBlock
          reasoningText={rendered.reasoningText}
          toolParts={rendered.toolParts}
          isStreaming={rendered.isActivityStreaming}
          onToolApproval={onToolApproval}
        />
      ) : null}

      <AttachmentPartView files={rendered.files} isUser={message.role === "user"} />

      {rendered.textParts.map((part) => (
        <TextPartView key={part.key} text={part.text} isUser={message.role === "user"} />
      ))}

      {message.role !== "assistant"
        ? rendered.toolParts.map((part, index) => (
            <ToolPartView
              key={`${part.type}-${"toolCallId" in part ? part.toolCallId : index}`}
              part={part}
              onToolApproval={onToolApproval}
            />
          ))
        : null}
    </>
  );
}

function AssistantActivityBlock({
  reasoningText,
  toolParts,
  isStreaming,
  onToolApproval,
}: {
  reasoningText: string;
  toolParts: UIMessagePart<any, any>[];
  isStreaming: boolean;
  onToolApproval: (id: string, approved: boolean, reason?: string) => void;
}) {
  const hasReasoning = Boolean(reasoningText.trim());
  const hasTools = toolParts.length > 0;

  if (!hasReasoning && !hasTools) {
    return null;
  }

  return (
    <Reasoning className="mb-2 w-full" isStreaming={isStreaming}>
      <ReasoningTrigger />
      <ReasoningContent className="surface-raised rounded-[var(--control-radius)] p-2 text-xs leading-5">
        <div className="space-y-2">
          {hasReasoning ? (
            <div className="ai-markdown prose prose-sm max-w-none text-muted-foreground">
              <Streamdown>{reasoningText}</Streamdown>
            </div>
          ) : null}

          {hasTools ? (
            <ToolActivityTrace
              toolParts={toolParts}
              defaultOpen={isStreaming}
            />
          ) : null}

          {toolParts.map((part, index) => (
            <ToolPartView
              key={`${part.type}-${"toolCallId" in part ? part.toolCallId : index}`}
              part={part}
              onToolApproval={onToolApproval}
            />
          ))}
        </div>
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
  const imageResult = getImageToolResult(toolName, part);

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

  if (part.state === "output-available" && isChromeAgentToolName(toolName)) {
    return null;
  }

  return (
    <Tool
      className="surface-raised mt-2 mb-0 overflow-hidden rounded-[var(--control-radius)]"
      defaultOpen={part.state === "output-error" || part.state === "output-denied"}
    >
      <ToolHeader
        type={part.type as any}
        state={part.state as any}
        title={label}
        className="px-2 py-2 text-xs"
      />
      <ToolContent className="space-y-2 px-3 py-2">
        {imageResult ? <GeneratedImageResult result={imageResult} /> : null}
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

type GeneratedImageResultData = {
  images: Array<{
    id?: string;
    dataUrl: string;
    mediaType?: string;
  }>;
  model?: string;
  prompt?: string;
};

function GeneratedImageResult({ result }: { result: GeneratedImageResultData }) {
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {result.images.map((image, index) => (
          <figure
            key={image.id ?? `${image.mediaType ?? "image"}-${index}`}
            className="overflow-hidden rounded-[var(--control-radius)] border border-border/60 bg-background/40"
          >
            <img
              src={image.dataUrl}
              alt={`Generated image ${index + 1}`}
              className="aspect-square w-full object-cover"
              loading="lazy"
            />
            <figcaption className="flex items-center justify-between gap-2 px-2 py-1.5 text-[11px] text-muted-foreground">
              <span>{image.mediaType ?? "image"}</span>
              <a
                className="inline-flex h-6 items-center rounded-[var(--control-radius)] border border-border/70 px-2 text-foreground hover:bg-muted"
                download={`agent-chrome-image-${index + 1}.${imageExtension(image.mediaType)}`}
                href={image.dataUrl}
              >
                Download
              </a>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="space-y-1 text-[11px] leading-4 text-muted-foreground">
        {result.model ? <p>Model: {result.model}</p> : null}
        {result.prompt ? <p className="line-clamp-2">Prompt: {result.prompt}</p> : null}
      </div>
    </div>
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
      className="surface-raised mt-2 rounded-[var(--control-radius)] px-3 py-2"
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
  defaultOpen = false,
}: {
  toolParts: UIMessagePart<any, any>[];
  defaultOpen?: boolean;
}) {
  return (
    <ChainOfThought
      className="rounded-[var(--control-radius)] border border-border/60 bg-background/30 p-2"
      defaultOpen={defaultOpen}
    >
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
  const isActivityStreaming =
    isLastMessage &&
    isStreaming &&
    (reasoningParts.length > 0 || toolParts.length > 0 || lastTextHasOpenThink);

  return {
    reasoningText: reasoningParts.map((part) => part.trim()).filter(Boolean).join("\n\n"),
    textParts,
    files,
    toolParts,
    isReasoningStreaming,
    isActivityStreaming,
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

function messageToMarkdown(message: UIMessage) {
  const chunks: string[] = [];

  for (const part of message.parts) {
    if (part.type === "text") {
      if (message.role === "assistant") {
        chunks.push(...splitThinkBlocks(part.text).visible);
      } else {
        chunks.push(part.text);
      }
      continue;
    }

    if (part.type === "file") {
      chunks.push(`[Attachment: ${part.filename ?? part.mediaType ?? "file"}]`);
    }
  }

  return chunks.map((chunk) => chunk.trim()).filter(Boolean).join("\n\n");
}

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function getToolLabel(toolName: string) {
  return (
    dangerousToolLabels[toolName] ??
    agentToolMetadata.find((tool) => tool.name === toolName)?.label ??
    supermemoryAgentToolMetadata.find((tool) => tool.name === toolName)?.label ??
    chromeAgentToolMetadata.find((tool) => tool.name === toolName)?.label ??
    toolName.replace(/([a-z])([A-Z])/g, "$1 $2")
  );
}

function getApprovalSentence(toolName: string) {
  switch (toolName) {
    case "openUrlOrNavigate":
      return "Approve opening a browser URL.";
    case "copyToClipboard":
      return "Approve copying text to your clipboard.";
    case "createMemory":
      return "Approve creating a local personalization memory.";
    case "updateMemory":
      return "Approve editing a local personalization memory.";
    case "deleteMemory":
      return "Approve deleting a local personalization memory.";
    case "mergeMemories":
      return "Approve merging local personalization memories.";
    case "addMemory":
      return "Approve saving this memory to Supermemory.";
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
      return getCompletedToolMessage(toolName, part);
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

function getImageToolResult(
  toolName: string,
  part: UIMessagePart<any, any>,
): GeneratedImageResultData | undefined {
  if (toolName !== "createImage" || !isToolUIPart(part) || part.state !== "output-available") {
    return undefined;
  }

  const output = part.output;
  if (!output || typeof output !== "object") {
    return undefined;
  }

  const candidate = output as {
    images?: unknown;
    model?: unknown;
    prompt?: unknown;
  };
  if (!Array.isArray(candidate.images)) {
    return undefined;
  }

  const images: GeneratedImageResultData["images"] = [];
  for (const image of candidate.images) {
    if (!image || typeof image !== "object") {
      continue;
    }

    const item = image as {
      id?: unknown;
      dataUrl?: unknown;
      mediaType?: unknown;
    };

    if (
      typeof item.dataUrl !== "string" ||
      !item.dataUrl.startsWith("data:image/")
    ) {
      continue;
    }

    images.push({
      dataUrl: item.dataUrl,
      ...(typeof item.id === "string" ? { id: item.id } : {}),
      ...(typeof item.mediaType === "string" ? { mediaType: item.mediaType } : {}),
    });
  }

  if (images.length === 0) {
    return undefined;
  }

  return {
    images,
    ...(typeof candidate.model === "string" ? { model: candidate.model } : {}),
    ...(typeof candidate.prompt === "string" ? { prompt: candidate.prompt } : {}),
  };
}

function imageExtension(mediaType?: string) {
  switch (mediaType) {
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "image/png":
    default:
      return "png";
  }
}

function getCompletedToolMessage(toolName: string, part: UIMessagePart<any, any>) {
  if (toolName === "createMemory") {
    return "Memory created locally.";
  }

  if (toolName === "updateMemory") {
    return "Memory edited locally.";
  }

  if (toolName === "deleteMemory") {
    return "Memory deleted locally.";
  }

  if (toolName === "mergeMemories") {
    return "Memory records merged locally.";
  }

  if (toolName === "addMemory") {
    return "Memory saved to Supermemory.";
  }

  if (!isToolUIPart(part)) {
    return "Tool completed.";
  }

  const output = part.output;
  if (output && typeof output === "object") {
    const status = (output as { status?: unknown }).status;
    const message = (output as { message?: unknown }).message;

    if (status === "denied") {
      return typeof message === "string" ? message : "Chrome tool denied by user.";
    }

    if (typeof message === "string" && message.trim()) {
      return message.length > 160 ? `${message.slice(0, 160)}...` : message;
    }
  }

  return "Tool completed.";
}
