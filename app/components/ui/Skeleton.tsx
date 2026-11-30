interface SkeletonProps {
  className?: string;
}

/**
 * A quiet data placeholder. Size it to the line it stands in for, `h-lh` plus that line's text style (`h-lh w-28 text-data-display`), so the final text takes exactly its place.
 */
export const Skeleton = ({ className = "" }: SkeletonProps) => (
  <span
    className={`block bg-surface-900 motion-safe:animate-pulse ${className}`}
    aria-hidden="true"
  />
);
