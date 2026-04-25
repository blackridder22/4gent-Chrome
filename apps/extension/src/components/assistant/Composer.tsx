import { useRef, useState } from "react";
import {
  FileText,
  Link,
  Mic,
  Search,
  Send,
  Square,
  Wand2,
  X,
} from "lucide-react";
import type { FileUIPart } from "ai";
import type { ModelId } from "@4gent/shared";
import { Button } from "@/components/ui/button";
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
  apiUrl,
  files,
  onAttachFiles,
  onRemoveFile,
}: {
  input: string;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  status: "submitted" | "streaming" | "ready" | "error";
  modelId: ModelId;
  onModelChange: (value: ModelId) => void;
  apiUrl: string;
  files: FileUIPart[];
  onAttachFiles: (files: FileList) => void;
  onRemoveFile: (index: number) => void;
}) {
  const isBusy = status === "submitted" || status === "streaming";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);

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
          <div className="flex flex-wrap gap-1.5 border-t px-3 py-2">
            {files.map((file, index) => (
              <div
                key={`${file.filename}-${index}`}
                className="flex max-w-full items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs text-muted-foreground"
              >
                <FileText className="size-3.5 shrink-0" />
                <span className="max-w-[180px] truncate">{file.filename ?? "File"}</span>
                <button
                  type="button"
                  className="rounded-sm hover:text-foreground"
                  aria-label={`Remove ${file.filename ?? "file"}`}
                  onClick={() => onRemoveFile(index)}
                >
                  <X className="size-3" />
                </button>
              </div>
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
            title="Voice input is planned after the first chat slice."
          >
            <Mic className="size-3.5 text-muted-foreground" />
          </Button>
        </div>
      </div>
    </form>
  );
}
