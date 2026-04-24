import { models, type ModelId } from "@4gent/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function ModelSelect({
  value,
  onValueChange,
}: {
  value: ModelId;
  onValueChange: (value: ModelId) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onValueChange(next as ModelId)}>
      <SelectTrigger size="sm" className="h-7 w-[158px] bg-background text-xs">
        <SelectValue placeholder="Select a model" />
      </SelectTrigger>
      <SelectContent>
        {models.map((model) => (
          <SelectItem key={model.id} className="text-xs" value={model.id}>
            {model.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
