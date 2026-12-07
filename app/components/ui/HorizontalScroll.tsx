import {
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from "react";

const fades = {
  base: "from-base-950/90",
  surface: "from-surface-950/90",
} as const;

interface HorizontalScrollProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** The surface behind the content, which the right-edge fade blends into. */
  fade: keyof typeof fades;
  /** On the scroller, such as its layout or a height cap. */
  className?: string;
  /** On the frame around the scroller, such as a border, which then stays clear of the fade. */
  frameClassName?: string;
  /** On the fade, such as hiding it where the scroller dissolves into another layout. */
  fadeClassName?: string;
}

/**
 * A sideways scroller whose right edge fades out while more content lies beyond it, so tabs and tables that do not fit say they continue.
 * The fade follows scrolling and any change in size of the scroller or its content; under reduced motion it appears and leaves without a transition.
 * Other attributes, such as a role or `tabIndex`, go to the scroller.
 */
const HorizontalScroll = ({
  children,
  fade,
  className = "",
  frameClassName = "",
  fadeClassName = "",
  ...props
}: HorizontalScrollProps) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    // One pixel of slack absorbs the subpixel widths some zoom levels report at the very end.
    const update = () =>
      setMore(
        scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1,
      );

    update();
    scroller.addEventListener("scroll", update, { passive: true });

    const observer = new ResizeObserver(update);
    observer.observe(scroller);

    for (const child of scroller.children) observer.observe(child);

    return () => {
      scroller.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);

  return (
    <div className={`relative min-w-0 ${frameClassName}`}>
      {/* Horizontal scrolling forces an overflow box on both axes; a scroller without its own height cap clips the vertical one through `className`. */}
      <div
        ref={scrollerRef}
        className={`overflow-x-auto ${className}`}
        {...props}
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l to-transparent motion-safe:transition-opacity motion-safe:duration-200 ${fades[fade]} ${more ? "opacity-100" : "opacity-0"} ${fadeClassName}`}
      />
    </div>
  );
};

export { HorizontalScroll };
