import { useEffect, useRef, useState } from "react";
import {
  Link,
  Loader2,
  Mic,
  Search,
  Send,
  Square,
  Wand2,
  Wrench,
} from "lucide-react";
import type { FileUIPart } from "ai";
import {
  agentToolMetadata,
  getReasoningCapability,
  isOllamaModelId,
  type ModelId,
  type ReasoningEffort,
} from "@4gent/shared";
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
  toolsEnabled,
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
  toolsEnabled: boolean;
}) {
  const isBusy = status === "submitted" || status === "streaming";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimeoutRef = useRef<number | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const isRecording = transcriptionStatus === "recording";
  const isTranscribing = transcriptionStatus === "transcribing";
  const trimmedInput = input.trimStart();
  const slashQuery = trimmedInput.startsWith("/") && !trimmedInput.includes(" ")
    ? trimmedInput.slice(1).toLowerCase()
    : undefined;
  const slashTools =
    !toolsEnabled || slashQuery === undefined
      ? []
      : agentToolMetadata.filter((tool) =>
          [tool.command.slice(1), tool.label, tool.name]
            .join(" ")
            .toLowerCase()
            .includes(slashQuery),
        );
  const reasoningCapability = getReasoningCapability(modelId);
  const showReasoningEffort = reasoningCapability.kind !== "none";
  const isOllamaModel = isOllamaModelId(modelId);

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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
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

      recorder.start();
      onRecordingChange(true);
      recordingTimeoutRef.current = window.setTimeout(stopRecording, 90_000);
    } catch {
      onRecordingChange(false);
      onRecordingError(
        "Microphone permission was denied or no microphone is available.",
      );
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

  return (
    <form
      className="relative flex-col rounded-md ring-1 ring-border"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <div className="relative">
        <Textarea
          value={input}
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSend();
            }
          }}
          placeholder="Ask me anything..."
          className="peer composer-textarea resize-none rounded-b-none border-none bg-transparent py-3 pe-11 ps-9 shadow-none"
        />
        <Search className="pointer-events-none absolute start-3 top-[15px] size-4 text-muted-foreground/80" />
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
        {slashTools.length > 0 ? (
          <div className="absolute bottom-full left-2 right-2 z-20 mb-2 max-h-64 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
            {slashTools.map((tool) => (
              <button
                key={tool.name}
                type="button"
                className="flex w-full items-start gap-2 rounded-sm px-2 py-2 text-left hover:bg-accent hover:text-accent-foreground"
                onClick={() => onInputChange(`${tool.command} `)}
              >
                <Wrench className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block text-xs font-medium">
                    {tool.command} · {tool.label}
                  </span>
                  <span className="block text-[11px] leading-4 text-muted-foreground">
                    {tool.description}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : null}
        <Button
          className="absolute bottom-3 end-3 size-7"
          variant="ghost"
          size="icon"
          type={isBusy ? "button" : "submit"}
          onClick={isBusy ? onStop : undefined}
          disabled={!isBusy && !input.trim() && files.length === 0}
          aria-label={isBusy ? "Stop response" : "Send message"}
        >
          {isBusy ? <Square className="size-3.5" /> : <Send className="size-3.5" />}
        </Button>
      </div>

      <div className="composer-toolbar rounded-b-md border-t bg-muted/50 px-3 py-2">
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
              className="h-7 w-[7.75rem] shrink-0"
              aria-label="Reasoning"
              title="Reasoning"
            >
              <SelectValue placeholder="Reasoning" />
            </SelectTrigger>
            <SelectContent>
              {reasoningCapability.kind === "toggle" ? (
                <>
                  <SelectItem value="off">
                    {isOllamaModel ? "Thinking off" : "Reasoning off"}
                  </SelectItem>
                  <SelectItem value="on">
                    {isOllamaModel ? "Thinking on" : "Reasoning on"}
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
            <Link className="size-3.5 text-muted-foreground" />
            <span className="composer-action-label">Attach</span>
          </Button>
          <div className="relative">
            <Button
              className="composer-action-button h-7 gap-1.5 px-2 text-xs"
              variant="ghost"
              type="button"
              onClick={() => setShowShortcuts((current) => !current)}
            >
              <Wand2 className="size-3.5 text-muted-foreground" />
              <span className="composer-action-label">Shortcuts</span>
            </Button>
            {showShortcuts ? (
              <div className="absolute bottom-9 right-0 z-20 w-[min(16rem,calc(100vw-2rem))] rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
                {shortcuts.map((shortcut) => (
                  <button
                    key={shortcut.label}
                    type="button"
                    className="block w-full rounded-sm px-2 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground"
                    onClick={() => {
                      onInputChange(shortcut.prompt);
                      setShowShortcuts(false);
                    }}
                  >
                    {shortcut.label}
                  </button>
                ))}
              </div>
            ) : null}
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
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
            ) : (
              <Mic
                className={
                  isRecording
                    ? "size-3.5 text-destructive"
                    : "size-3.5 text-muted-foreground"
                }
              />
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}

function toAttachmentData(file: FileUIPart, index: number): AttachmentData {
  return {
    ...file,
    id: `${file.filename ?? "file"}-${index}`,
  };
}
