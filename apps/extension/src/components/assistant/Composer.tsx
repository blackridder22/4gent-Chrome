import { useEffect, useRef, useState } from "react";
import {
  Link,
  Loader2,
  Mic,
  Send,
  Square,
  Wand2,
  Wrench,
} from "lucide-react";
import type { FileUIPart } from "ai";
import {
  agentToolMetadata,
  chromeToolCommand,
  getReasoningCapability,
  isOllamaModelId,
  quickActions,
  type ModelId,
  type ReasoningEffort,
  type ToolSettings,
} from "@agent-chrome/shared";
import {
  Attachment,
  AttachmentInfo,
  AttachmentPreview,
  AttachmentRemove,
  Attachments,
  type AttachmentData,
} from "@/components/ai-elements/attachments";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ModelSelect } from "./ModelSelect";

const shortcuts = [
  {
    label: "Summarize selection",
    prompt: "Summarize the selected text. Keep the summary concise and practical.",
  },
  {
    label: "Analyze page",
    prompt:
      "Analyze the current page. Give me key points, risks, and useful takeaways.",
  },
  {
    label: "Help me write",
    prompt: "Help me write this clearly and professionally:",
  },
  {
    label: "Extract action items",
    prompt:
      "Extract the action items, owners, dates, and unresolved questions from this context.",
  },
];

export function Composer({
  input,
  onInputChange,
  onSend,
  onStop,
  status,
  modelId,
  onModelChange,
  reasoningEffort,
  onReasoningEffortChange,
  apiUrl,
  files,
  onAttachFiles,
  onRemoveFile,
  transcriptionStatus,
  onRecordingChange,
  onRecordingError,
  onTranscribe,
  toolSettings,
}: {
  input: string;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  status: "submitted" | "streaming" | "ready" | "error";
  modelId: ModelId;
  onModelChange: (value: ModelId) => void;
  reasoningEffort?: ReasoningEffort;
  onReasoningEffortChange: (value: ReasoningEffort | undefined) => void;
  apiUrl: string;
  files: FileUIPart[];
  onAttachFiles: (files: FileList) => void;
  onRemoveFile: (index: number) => void;
  transcriptionStatus: "idle" | "recording" | "transcribing" | "error";
  onRecordingChange: (isRecording: boolean) => void;
  onRecordingError: (message: string) => void;
  onTranscribe: (audio: Blob) => void;
  toolSettings: ToolSettings;
}) {
  const isBusy = status === "submitted" || status === "streaming";
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimeoutRef = useRef<number | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [activeSlashIndex, setActiveSlashIndex] = useState(0);
  const isRecording = transcriptionStatus === "recording";
  const isTranscribing = transcriptionStatus === "transcribing";
  const trimmedInput = input.trimStart();
  const slashQuery = slashMenuOpen && isSlashCommandCandidate(input)
    ? trimmedInput.slice(1).toLowerCase()
    : undefined;
  const slashCommands =
    slashQuery === undefined
      ? []
      : getSlashCommands(toolSettings).filter((command) =>
          [command.command.slice(1), command.label, command.description]
            .join(" ")
            .toLowerCase()
            .includes(slashQuery),
        );
  const reasoningCapability = getReasoningCapability(modelId);
  const showReasoningEffort = reasoningCapability.kind !== "none";
  const isOllamaModel = isOllamaModelId(modelId);
  const isThinkingToggleModel =
    isOllamaModel ||
    modelId.startsWith("moonshotai/") ||
    modelId.startsWith("mistral/");
  const reasoningControlLabel = isThinkingToggleModel ? "Thinking" : "Reasoning";
  const chromeStatusLabel =
    toolSettings.mode === "off" || !toolSettings.chromeTools.enabled
      ? "Chrome tools off"
      : toolSettings.chromeTools.approvalMode === "automatic"
        ? "Chrome tools on · Automatic"
        : "Chrome tools on · Approval required";

  useEffect(() => {
    setActiveSlashIndex(0);
  }, [slashQuery, slashCommands.length]);

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;

    if (recordingTimeoutRef.current) {
      window.clearTimeout(recordingTimeoutRef.current);
      recordingTimeoutRef.current = null;
    }

    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  };

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone recording is not available in this browser context.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedAudioMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recordingChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      });

      recorder.addEventListener("stop", () => {
        stream.getTracks().forEach((track) => track.stop());
        onRecordingChange(false);

        const audio = new Blob(recordingChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        recordingChunksRef.current = [];
        mediaRecorderRef.current = null;

        if (audio.size > 0) {
          onTranscribe(audio);
        }
      });

      recorder.addEventListener("error", (event) => {
        stream.getTracks().forEach((track) => track.stop());
        onRecordingChange(false);
        onRecordingError(
          event.error?.message || "Microphone recording failed while capturing audio.",
        );
      });

      recorder.start();
      onRecordingChange(true);
      recordingTimeoutRef.current = window.setTimeout(stopRecording, 90_000);
    } catch (error) {
      onRecordingChange(false);
      onRecordingError(getMicrophoneErrorMessage(error));
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
      return;
    }

    void startRecording();
  };

  useEffect(() => {
    return () => {
      if (recordingTimeoutRef.current) {
        window.clearTimeout(recordingTimeoutRef.current);
      }
      const recorder = mediaRecorderRef.current;
      recorder?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const focusTextarea = () => {
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const closeSlashMenu = () => {
    setSlashMenuOpen(false);
    setActiveSlashIndex(0);
  };

  const applySlashCommand = (command: SlashCommand) => {
    if (command.kind === "prompt") {
      onInputChange(command.prompt);
    } else {
      onInputChange(`${command.command} `);
    }

    closeSlashMenu();
    focusTextarea();
  };

  const slashMenu =
    slashMenuOpen && slashQuery !== undefined ? (
      <div className="surface-raised absolute bottom-full left-2 right-2 z-50 mb-2 max-h-64 overflow-y-auto rounded-[var(--surface-radius)] p-1 text-popover-foreground">
        {slashCommands.length > 0 ? (
          slashCommands.map((command, index) => {
            const Icon = command.kind === "prompt" ? Wand2 : Wrench;

            return (
              <button
                key={command.command}
                type="button"
                className={`flex w-full items-start gap-2 rounded-[var(--control-radius)] px-2 py-2 text-left transition ${
                  index === activeSlashIndex ? "bg-muted text-foreground" : "hover:bg-muted"
                }`}
                onMouseEnter={() => setActiveSlashIndex(index)}
                onClick={() => applySlashCommand(command)}
              >
                <Icon className="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">
                    {command.command} · {command.label}
                  </span>
                  <span className="block truncate text-[11px] leading-4 text-muted-foreground">
                    {command.description}
                  </span>
                </span>
                <span className="status-pill shrink-0 rounded-[var(--control-radius)] px-1.5 py-0.5 text-[10px]">
                  {command.status}
                </span>
              </button>
            );
          })
        ) : (
          <div className="px-2 py-2 text-xs text-muted-foreground">
            No commands found.
          </div>
        )}
      </div>
    ) : null;

  const shortcutsMenu = showShortcuts ? (
    <div className="surface-raised absolute bottom-10 right-3 z-50 w-[min(16rem,calc(100vw-2rem))] rounded-[var(--surface-radius)] p-1 text-popover-foreground">
      {shortcuts.map((shortcut) => (
        <button
          key={shortcut.label}
          type="button"
          className="block w-full rounded-[var(--control-radius)] px-2 py-1.5 text-left text-xs hover:bg-muted"
          onClick={() => {
            onInputChange(shortcut.prompt);
            setShowShortcuts(false);
          }}
        >
          {shortcut.label}
        </button>
      ))}
    </div>
  ) : null;

  return (
    <div className="relative">
      {slashMenu}
      {shortcutsMenu}
      <form
        className="composer-shell relative flex-col"
        data-agent-state={status}
        onSubmit={(event) => {
          event.preventDefault();
          onSend();
        }}
      >
      <div className="relative">
        <Textarea
          ref={textareaRef}
          value={input}
          onChange={(event) => {
            const nextValue = event.target.value;
            onInputChange(nextValue);
            setSlashMenuOpen(isSlashCommandCandidate(nextValue));
          }}
          onFocus={() => {
            if (isSlashCommandCandidate(input)) {
              setSlashMenuOpen(true);
            }
          }}
          onKeyDown={(event) => {
            if (slashMenuOpen && slashCommands.length > 0) {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveSlashIndex((current) => (current + 1) % slashCommands.length);
                return;
              }

              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveSlashIndex(
                  (current) =>
                    (current - 1 + slashCommands.length) % slashCommands.length,
                );
                return;
              }

              if (event.key === "Enter" || event.key === "Tab") {
                event.preventDefault();
                applySlashCommand(slashCommands[activeSlashIndex]);
                return;
              }
            }

            if (slashMenuOpen && event.key === "Escape") {
              event.preventDefault();
              closeSlashMenu();
              return;
            }

            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSend();
            }
          }}
          placeholder="COMMAND_INPUT..."
          className="peer composer-textarea resize-none rounded-b-none border-none bg-transparent py-3.5 pe-11 ps-4 shadow-none focus-visible:ring-0"
        />
        {files.length > 0 ? (
          <Attachments variant="inline" className="border-t px-3 py-2">
            {files.map((file, index) => (
              <Attachment
                key={`${file.filename}-${index}`}
                data={toAttachmentData(file, index)}
                onRemove={() => onRemoveFile(index)}
              >
                <AttachmentPreview />
                <AttachmentInfo />
                <AttachmentRemove label={`Remove ${file.filename ?? "file"}`} />
              </Attachment>
            ))}
          </Attachments>
        ) : null}
        <Button
          className="agent-send-button absolute bottom-3 end-3 size-7"
          variant={isBusy ? "outline" : "default"}
          size="icon"
          type={isBusy ? "button" : "submit"}
          onClick={isBusy ? onStop : undefined}
          disabled={!isBusy && !input.trim() && files.length === 0}
          aria-label={isBusy ? "Stop response" : "Send message"}
        >
          {isBusy ? <Square className="size-3.5" /> : <Send className="size-3.5" />}
        </Button>
      </div>

      <div className="composer-toolbar border-t px-3 py-2">
        <ModelSelect value={modelId} onValueChange={onModelChange} apiUrl={apiUrl} />
        {showReasoningEffort ? (
          <Select
            value={
              reasoningCapability.kind === "toggle"
                ? reasoningEffort
                  ? "on"
                  : "off"
                : reasoningEffort
            }
            onValueChange={(value) => {
              if (reasoningCapability.kind === "toggle") {
                onReasoningEffortChange(value === "on" ? "medium" : undefined);
                return;
              }

              onReasoningEffortChange(value as ReasoningEffort);
            }}
          >
            <SelectTrigger
              size="sm"
              className="control-compact h-7 w-[7.75rem] shrink-0 text-xs"
              aria-label={reasoningControlLabel}
              title={reasoningControlLabel}
            >
              <SelectValue placeholder={reasoningControlLabel} />
            </SelectTrigger>
            <SelectContent>
              {reasoningCapability.kind === "toggle" ? (
                <>
                  <SelectItem value="off">
                    {isThinkingToggleModel ? "Thinking off" : "Reasoning off"}
                  </SelectItem>
                  <SelectItem value="on">
                    {isThinkingToggleModel ? "Thinking on" : "Reasoning on"}
                  </SelectItem>
                </>
              ) : (
                reasoningCapability.options.map((effort) => (
                  <SelectItem key={effort} value={effort}>
                    {effort}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        ) : null}
        <div className="composer-actions flex min-w-0 items-center justify-end gap-1">
          <span
            className="status-pill hidden max-w-[10rem] truncate rounded-[var(--control-radius)] px-2 py-1 text-[11px] sm:inline-flex"
            title={chromeStatusLabel}
          >
            {chromeStatusLabel}
          </span>
          <input
            ref={fileInputRef}
            className="hidden"
            type="file"
            multiple
            onChange={(event) => {
              if (event.currentTarget.files?.length) {
                onAttachFiles(event.currentTarget.files);
                event.currentTarget.value = "";
              }
            }}
          />
          <Button
            className="composer-action-button h-7 gap-1.5 px-2 text-xs"
            variant="ghost"
            type="button"
            onClick={() => fileInputRef.current?.click()}
          >
            <Link className="size-3.5" />
            <span className="composer-action-label">Attach</span>
          </Button>
          <div className="relative">
            <Button
              className="composer-action-button h-7 gap-1.5 px-2 text-xs"
              variant="ghost"
              type="button"
              onClick={() => setShowShortcuts((current) => !current)}
            >
              <Wand2 className="size-3.5" />
              <span className="composer-action-label">Shortcuts</span>
            </Button>
          </div>
          <Button
            className="size-7"
            variant="ghost"
            size="icon"
            type="button"
            title={isRecording ? "Stop recording" : "Record voice input"}
            onClick={toggleRecording}
            disabled={isBusy || isTranscribing}
          >
            {isTranscribing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Mic
                className={
                  isRecording
                    ? "size-3.5 text-destructive"
                    : "size-3.5"
                }
              />
            )}
          </Button>
        </div>
      </div>
      </form>
    </div>
  );
}

function toAttachmentData(file: FileUIPart, index: number): AttachmentData {
  return {
    ...file,
    id: `${file.filename ?? "file"}-${index}`,
  };
}

type SlashCommand =
  | {
      kind: "prompt";
      command: `/${string}`;
      label: string;
      description: string;
      status: string;
      prompt: string;
    }
  | {
      kind: "tool" | "chrome";
      command: `/${string}`;
      label: string;
      description: string;
      status: string;
    };

const quickActionCommands = {
  "summarize-text": "/summarize",
  "help-me-write": "/write",
  "make-a-plan": "/plan",
  "analyze-page": "/analyze",
} as const;

function isSlashCommandCandidate(value: string) {
  const trimmed = value.trimStart();
  return trimmed.startsWith("/") && !/\s/.test(trimmed);
}

function getSlashCommands(toolSettings: ToolSettings): SlashCommand[] {
  const toolStatus =
    toolSettings.mode === "off"
      ? "Off"
      : toolSettings.mode === "slash-only"
        ? "Slash"
        : "Auto";
  const chromeStatus =
    toolSettings.mode === "off"
      ? "Off"
      : toolSettings.chromeTools.enabled
        ? toolSettings.chromeTools.approvalMode === "automatic"
          ? "Auto"
          : "Approval"
        : "Off";

  return [
    ...quickActions.map((action) => ({
      kind: "prompt" as const,
      command: quickActionCommands[action.id],
      label: action.label,
      description: action.prompt,
      status: "Prompt",
      prompt: action.prompt,
    })),
    {
      kind: "chrome" as const,
      command: chromeToolCommand,
      label: "Agent Chrome",
      description: "Prefer browser-control workflow for this request.",
      status: chromeStatus,
    },
    ...agentToolMetadata.flatMap((tool) =>
      "command" in tool
        ? [
            {
              kind: "tool" as const,
              command: tool.command,
              label: tool.label,
              description: tool.description,
              status: toolStatus,
            },
          ]
        : [],
    ),
  ];
}

function getSupportedAudioMimeType() {
  return [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
  ].find((mimeType) => MediaRecorder.isTypeSupported(mimeType));
}

function getMicrophoneErrorMessage(error: unknown) {
  if (error instanceof Error) {
    switch (error.name) {
      case "NotAllowedError":
      case "PermissionDeniedError":
        return "Microphone permission is denied. Allow microphone access for Agent Chrome in Chrome extension settings, then try again.";
      case "NotFoundError":
      case "DevicesNotFoundError":
        return "No microphone was found. Connect or enable a microphone, then try again.";
      case "NotReadableError":
      case "TrackStartError":
        return "The microphone is already in use or cannot be read by Chrome.";
      case "SecurityError":
        return "Chrome blocked microphone access for this extension context.";
      default:
        return error.message || "Unable to start microphone recording.";
    }
  }

  return "Unable to start microphone recording.";
}
