"use client";

import { useEffect, useRef, type ReactNode } from "react";

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * The /work index's entrance for a section panel: when the drawer lands
 * (`data-phase="open"`) the column gets `data-work-anim="on"`, which plays the
 * shared `wd-work-soft` beat on the Breadcrumb and then on the copy block (one
 * 40ms slot later, as the first row follows it on /work). Rules live in
 * work-list.css. A panel that mounts into an already-open drawer is a section
 * swap (Play to About): it replays the same beat on its own content. Reduced
 * motion never sets the attribute, so the panel just appears.
 */
export function SectionEntrance({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    const layer = root?.closest<HTMLElement>(".wd-expand-layer");

    if (!root || !layer) return;

    const reduce = prefersReducedMotion();
    let entered = false;

    const play = () => {
      if (entered || reduce) return;
      entered = true;
      root.dataset.workAnim = "on";
    };

    const apply = () => {
      const phase = layer.dataset.phase;

      if (phase === "open") play();
      else if (phase === "closing" || phase === "closed") {
        entered = false;
        delete root.dataset.workAnim;
      }
    };

    apply();

    const observer = new MutationObserver(apply);
    observer.observe(layer, {
      attributes: true,
      attributeFilter: ["data-phase"],
    });

    return () => {
      observer.disconnect();
      delete root.dataset.workAnim;
    };
  }, []);

  return (
    <div className={className} ref={rootRef}>
      {children}
    </div>
  );
}
