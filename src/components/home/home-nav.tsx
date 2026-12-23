"use client";

import { NavOrb } from "@/components/player/nav-orb";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useTooltipWarm } from "@/components/nav/use-tooltip-warm";
import { NavItems } from "./nav-items";
import { RingLayers } from "./ring-hover";
import "./ring-hover.css";

/**
 * Home nav from the Figma 1440 frame (121:2253).
 *
 * The head is the orb mark: a 36px ball painted with the phase blob gradient
 * (bottom-left → top-right) and two matte eyes that look at a fine pointer, so
 * it recolours with the theme like the rest. Reduced motion and coarse
 * pointers leave the eyes still (see gaze-orb.tsx).
 *
 * The three labels are one run with a single capsule, then a divider and the
 * theme toggle: hovering slides it to the pointer with the theme toggle's stretch &
 * snap, so the nav and the toggle share one motion (see nav-items.tsx).
 *
 * The logo is a link home, and "Work" is the link home inside that run (see
 * nav-items.tsx). The reader's nav captures those two and plays the reverse
 * morph instead of navigating; Play and About stay focusable placeholders. The
 * orb carries a "Home" tooltip like the glyph's, and on the homepage it is the
 * page already on screen, so the dock swallows its click (no history entry, no
 * scroll jump).
 *
 * The bar is one hover host: its own fill moves to the ring surface, and
 * keyboard focus inside it (the theme toggle, the links) opens the ring.
 */
export function HomeNav({ label = "Primary" }: { label?: string }) {
  const tooltips = useTooltipWarm();

  return (
    <nav
      id="site-nav"
      aria-label={label}
      className="nav-bar ring-host flex h-16 items-center justify-between rounded-lg px-4"
      data-tooltip-warm={tooltips.warm}
      onPointerEnter={tooltips.onPointerEnter}
      onPointerLeave={tooltips.onPointerLeave}
    >
      <RingLayers fill="bg-surface-container-low" />

      <NavOrb />

      <div className="flex min-w-0 items-center gap-3">
        <NavItems />
        {/* The flex gap on each side adds to mx-3: 24px of air either way. */}
        <span
          aria-hidden="true"
          className="mx-3 hidden h-5 w-px shrink-0 bg-outline-variant md:block"
        />
        <ThemeToggle />
      </div>
    </nav>
  );
}
