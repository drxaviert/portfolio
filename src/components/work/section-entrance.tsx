"use client";

import { useCallback, useRef, type ReactNode } from "react";
import { clearEntrance, rowItems, tagPlaces } from "./entrance-stagger";
import { useDrawerEntrance } from "./use-drawer-entrance";

/**
 * The /work index's entrance for a section panel: armed as the drawer starts
 * opening, the column gets `data-work-anim="on"`, which plays the case study's
 * entrance (work-list.css) on the Breadcrumb and then on the rows, or on the copy
 * block, which is slot 1 (section-panel.tsx). On About everything enters
 * at once instead, with the panel (enter-with-panel.ts). The trigger is the one
 * /work uses (useDrawerEntrance), so a panel that arrives in an already-open
 * drawer (Play to About) replays it too. Reduced motion never sets the
 * attribute, so the panel just appears.
 */
export function SectionEntrance({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  const play = useCallback((root: HTMLElement, inFlight: boolean) => {
    clearEntrance(root);
    tagPlaces(rowItems(root));
    if (inFlight) root.dataset.workLead = "";
    else delete root.dataset.workLead;
    root.dataset.workAnim = "on";
  }, []);
  const reset = useCallback((root: HTMLElement) => {
    clearEntrance(root);
    delete root.dataset.workAnim;
    delete root.dataset.workLead;
  }, []);

  useDrawerEntrance(rootRef, { play, reset, playOnRest: true });

  return (
    <div className={className} ref={rootRef} data-work-pending="">
      {children}
    </div>
  );
}
