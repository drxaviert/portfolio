# Nav head slingshot

Where: the nav head (the orb in the site nav dock) on every page with the dock (home, /work, /about; not /dev, not under 768 where the mobile gate hides the dock). Prototype with tuning panel: `/dev/proto/nav-head-launch` (dev only).

- Code: `src/components/nav/head-slingshot.ts` (physics, `SLING_DEFAULTS`, the one config), `head-slingshot-host.tsx` (`HeadSlingshot`, mounted by `NavDock` as the dock element itself), `head-slingshot.css`. Production passes no config: no knobs, readout or panel.
- Click or Enter on the head goes home (the link's own behavior; on home it is the no-op it always was). A drag starts past 5px and never navigates.
- Pull the head back on an elastic band, release: it fires opposite to the pull, bounces and rolls (gravity, restitution, drag) and stays where it stops. No auto-return.
- Send it home: click it (no drag), press Esc, or drag it again to relaunch from where it lies. The real slot dims while it is away and keeps its 36px (no layout shift).
- Squash and stretch follow speed and impacts; shipped strength 0.4x (`deformStrength`).
- Route change: the dock lives in the root layout, so one instance persists; a head left away stays where it is on the next page. One clone only.
- States: idle, press, drag, flight, rest (loop stopped), return. Reduced motion: pull capped at 14px, no band or flight, critically damped return, no deformation.
- Resize re-clamps the head inside the window and wakes a resting head. Under 768 the gate hides the clone; it returns on widening. Unmount cleans up the rAF loop and listeners.
- Touch: `touch-action: none` on the head only; the rest of the page scrolls.
- Values and mapping: docs/design-system/motion.md, "Nav head slingshot".
