import type { InputHTMLAttributes } from "react";

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

/** A styled box over a real checkbox, which stays the control for keyboard and assistive technology; it takes every input attribute but `type`. */
const Checkbox = ({ className = "", ...props }: CheckboxProps) => (
  <span
    className={`relative grid size-5 shrink-0 place-items-center ${className}`}
  >
    <input
      type="checkbox"
      className="peer size-5 cursor-pointer appearance-none border border-base-700 bg-surface-900 checked:border-primary-500 checked:bg-primary-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 motion-safe:transition-colors"
      {...props}
    />
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      strokeWidth="2"
      className="pointer-events-none absolute size-3.5 stroke-base-950 opacity-0 peer-checked:opacity-100"
    >
      <path d="M3 8.5l3 3 7-7" />
    </svg>
  </span>
);

export { Checkbox };
