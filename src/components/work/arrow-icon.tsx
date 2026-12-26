const PATHS = {
  up: "M10 16.5v-13M5 8.5l5-5 5 5",
  left: "M16.5 10h-13M8.5 5l-5 5 5 5",
};

/**
 * The drawer's one line arrow, drawn at the label's own size and ink: "↑ Top"
 * (reader-rail.tsx) and a phone study's "← Work" (breadcrumb.tsx). Decorative:
 * the control's text names it.
 */
export function ArrowIcon({
  direction,
  className,
}: {
  direction: keyof typeof PATHS;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d={PATHS[direction]} />
    </svg>
  );
}
