import {
  ChartNetworkIcon,
  ImageIcon,
  MapIcon,
  PenToolIcon,
  ScanTextIcon,
} from "lucide-react";
import { quickActions } from "@agent-chrome/shared";

const iconMap = {
  "summarize-text": ScanTextIcon,
  "help-me-write": PenToolIcon,
  "make-a-plan": MapIcon,
  "analyze-page": ChartNetworkIcon,
} as const;

export function QuickActions({
  onSelectPrompt,
}: {
  onSelectPrompt: (prompt: string) => void;
}) {
  return (
    <div className="quick-actions flex flex-wrap items-center justify-center gap-2">
      {quickActions.map((action) => {
        const Icon = iconMap[action.id];

        return (
          <button
            key={action.id}
            type="button"
            className="context-chip inline-flex h-7 min-w-7 items-center gap-1.5 rounded-[var(--control-radius)] px-2 text-xs font-medium text-foreground transition hover:bg-secondary [&_svg]:size-3.5 [&_svg]:shrink-0"
            onClick={() => onSelectPrompt(action.prompt)}
          >
            <Icon aria-hidden="true" className="text-primary" />
            {action.label}
          </button>
        );
      })}
      <span
        className="context-chip inline-flex h-7 min-w-7 items-center gap-1.5 rounded-[var(--control-radius)] px-2 text-xs font-medium text-muted-foreground opacity-55 [&_svg]:size-3.5"
        title="Image generation is planned after the first chat slice."
      >
        <ImageIcon aria-hidden="true" className="text-primary" />
        Create image
      </span>
    </div>
  );
}
