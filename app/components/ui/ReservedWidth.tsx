import type { ReactNode } from "react";

interface ReservedWidthProps {
  children: ReactNode;
  /** What the slot can also hold, such as a button's other label; laid out invisibly to set the width. */
  alternatives: readonly ReactNode[];
}

/**
 * Takes the width of the widest of its contents and alternatives, with the content at its right end, so swapping one for another never reflows what sits
 * beside it; the spare width falls to the content's left rather than inside it. The alternatives are invisible and inert.
 */
const ReservedWidth = ({ children, alternatives }: ReservedWidthProps) => (
  <div className="grid shrink-0 justify-items-end">
    {alternatives.map((alternative, index) => (
      <div
        key={index}
        aria-hidden="true"
        inert
        className="invisible col-start-1 row-start-1"
      >
        {alternative}
      </div>
    ))}
    <div className="col-start-1 row-start-1">{children}</div>
  </div>
);

export { ReservedWidth };
