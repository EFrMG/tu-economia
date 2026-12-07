import type { ReactNode } from "react";

interface CollapseProps {
  open: boolean;
  children: ReactNode;
}

/**
 * Grows content in and out of the layout, so what sits below glides instead of jumping when a view adds or removes a block; it is the treatment of the Mi economía product list.
 * Closed content stays mounted but inert, out of reach of keyboard and assistive technology; reduced motion switches at once.
 * It owns no spacing: put the gap to its neighbour inside it, or a flex parent's gap stays behind when it closes.
 */
const Collapse = ({ open, children }: CollapseProps) => (
  <div
    inert={!open}
    className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-200 motion-safe:ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"}`}
  >
    <div className="min-h-0 overflow-hidden">{children}</div>
  </div>
);

export { Collapse };
