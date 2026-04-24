import { Link, Mic, Search, Send, Square, Wand2 } from "lucide-react";
import type { ModelId } from "@4gent/shared";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ModelSelect } from "./ModelSelect";

export function Composer({
  input,
  onInputChange,
  onSend,
  onStop,
  status,
  modelId,
  onModelChange,
}: {
  input: string;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  status: "submitted" | "streaming" | "ready" | "error";
  modelId: ModelId;
  onModelChange: (value: ModelId) => void;
}) {
  const isBusy = status === "submitted" || status === "streaming";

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
          className="peer min-h-[104px] resize-none rounded-b-none border-none bg-transparent py-3 pe-11 ps-9 shadow-none"
        />
        <Search className="pointer-events-none absolute start-3 top-[15px] size-4 text-muted-foreground/80" />
        <Button
          className="absolute bottom-3 end-3 size-7"
          variant="ghost"
          size="icon"
          type={isBusy ? "button" : "submit"}
          onClick={isBusy ? onStop : undefined}
          disabled={!isBusy && !input.trim()}
          aria-label={isBusy ? "Stop response" : "Send message"}
        >
          {isBusy ? <Square className="size-3.5" /> : <Send className="size-3.5" />}
        </Button>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-b-md border-t bg-muted/50 px-3 py-2">
        <ModelSelect value={modelId} onValueChange={onModelChange} />
        <div className="flex min-w-0 items-center gap-1">
          <Button className="h-7 gap-1.5 px-2 text-xs" variant="ghost" type="button">
            <Link className="size-3.5 text-muted-foreground" />
            Attach
          </Button>
          <Button className="h-7 gap-1.5 px-2 text-xs" variant="ghost" type="button">
            <Wand2 className="size-3.5 text-muted-foreground" />
            Shortcuts
          </Button>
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
