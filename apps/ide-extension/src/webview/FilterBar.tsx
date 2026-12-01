// "This workspace" / "All windows": two segmented buttons; the pressed one
// is marked with aria-pressed.
import { segmentedStyle, segmentStyle } from "./styles";
export type ListFilter = "workspace" | "all";
const OPTIONS: { value: ListFilter; label: string }[] = [
  { value: "workspace", label: "This workspace" },
  { value: "all", label: "All windows" },
];
export function FilterBar({ filter, onChange }: { filter: ListFilter; onChange: (filter: ListFilter) => void }) {
  return (
    <div role="group" aria-label="Episode source" style={segmentedStyle}>
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={filter === option.value}
          style={segmentStyle(filter === option.value)}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
