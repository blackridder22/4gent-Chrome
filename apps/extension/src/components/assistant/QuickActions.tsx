import {
  ChartNetworkIcon,
  ImageIcon,
  MapIcon,
  PenToolIcon,
  ScanTextIcon,
} from "lucide-react";
import { quickActions } from "@4gent/shared";
import { Badge } from "@/components/ui/badge";

const iconMap = {
  "summarize-text": ScanTextIcon,
  "help-me-write": PenToolIcon,
  "make-a-plan": MapIcon,
  "analyze-page": ChartNetworkIcon,
} as const;

const colorMap = {
  "summarize-text": "text-pink-500",
  "help-me-write": "text-yellow-500",
  "make-a-plan": "text-green-500",
  "analyze-page": "text-orange-500",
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
          <button key={action.id} type="button" onClick={() => onSelectPrompt(action.prompt)}>
            <Badge
              variant="secondary"
              className="h-7 min-w-7 cursor-pointer gap-1.5 rounded-md text-xs hover:bg-secondary/80 [&_svg]:size-3.5 [&_svg]:shrink-0"
            >
              <Icon aria-hidden="true" className={colorMap[action.id]} />
              {action.label}
            </Badge>
          </button>
        );
      })}
      <Badge
        variant="secondary"
        className="h-7 min-w-7 gap-1.5 rounded-md text-xs opacity-50 [&_svg]:size-3.5"
        title="Image generation is planned after the first chat slice."
      >
        <ImageIcon aria-hidden="true" className="text-blue-500" />
        Create image
      </Badge>
    </div>
  );
}
