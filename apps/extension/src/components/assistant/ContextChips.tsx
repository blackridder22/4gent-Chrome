import { FileText, Globe2, PanelTop, RefreshCw, TextSelect, X } from "lucide-react";
import type { BrowserContextPayload } from "@agent-chrome/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ContextScope = "tab" | "tabs" | "selection" | "pageExcerpt";

type ContextChip = {
  key: ContextScope;
  label: string;
  icon: typeof Globe2;
};

function isContextChip(chip: ContextChip | undefined): chip is ContextChip {
  return Boolean(chip);
}

export function ContextChips({
  context,
  isLoading,
  error,
  onRefresh,
  onRemove,
}: {
  context?: BrowserContextPayload;
  isLoading: boolean;
  error?: string;
  onRefresh: () => void;
  onRemove: (scope: ContextScope) => void;
}) {
  const chips = [
    context?.tab?.url || context?.tab?.title
      ? {
          key: "tab" as const,
          label: context.tab.title || "Current tab",
          icon: Globe2,
        }
      : undefined,
    context?.selection?.text
      ? {
          key: "selection" as const,
          label: "Selection",
          icon: TextSelect,
        }
      : undefined,
    context?.tabs?.length
      ? {
          key: "tabs" as const,
          label: `${context.tabs.length} open tabs`,
          icon: PanelTop,
        }
      : undefined,
    context?.pageExcerpt?.text
      ? {
          key: "pageExcerpt" as const,
          label: "Page excerpt",
          icon: FileText,
        }
      : undefined,
  ].filter(isContextChip);

  return (
    <div className="flex min-h-8 items-center gap-1.5 overflow-x-auto px-1 pb-2">
      {chips.map((chip) => {
        const Icon = chip.icon;

        return (
          <div
            key={chip.key}
            className="context-chip flex max-w-[180px] shrink-0 items-center gap-1.5 rounded-[var(--control-radius)] px-2 py-1 text-xs text-muted-foreground"
          >
            <Icon className="size-3.5 shrink-0" />
            <span className="truncate">{chip.label}</span>
            <button
              type="button"
              aria-label={`Remove ${chip.label}`}
              onClick={() => onRemove(chip.key)}
              className="rounded-sm hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          </div>
        );
      })}

      {error ? (
        <span className="truncate text-xs text-destructive">{error}</span>
      ) : null}

      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn("ms-auto size-7 shrink-0", isLoading && "animate-spin")}
        onClick={onRefresh}
        title="Refresh page context"
      >
        <RefreshCw className="size-3.5" />
      </Button>
    </div>
  );
}
