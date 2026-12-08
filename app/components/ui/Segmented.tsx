interface SegmentedProps<Value> {
  label: string;
  options: readonly { value: Value; label: string }[];
  selected: Value;
  disabled: boolean;
  onSelect: (value: Value) => void;
}

/** A row of mutually exclusive options, each a pressed or unpressed button. */
const Segmented = <Value,>({
  label,
  options,
  selected,
  disabled,
  onSelect,
}: SegmentedProps<Value>) => (
  <div
    className="flex w-fit border border-base-700"
    role="group"
    aria-label={label}
  >
    {options.map((option) => (
      <button
        key={option.label}
        type="button"
        disabled={disabled}
        onClick={() => onSelect(option.value)}
        aria-pressed={selected === option.value}
        className={`px-3 py-2 font-mono text-data-label transition-colors disabled:cursor-not-allowed ${selected === option.value ? "bg-primary-500 text-base-950 press:bg-primary-600" : "text-text-200 focus-visible:outline-none disabled:opacity-50 hocus:bg-surface-900/80 hocus:text-text-100 press:bg-overlay-900"}`}
      >
        {option.label}
      </button>
    ))}
  </div>
);

export { Segmented };
