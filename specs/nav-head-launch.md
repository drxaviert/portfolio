# Nav head slingshot

Where: the nav head (the orb in the site nav dock) on every page with the dock (home, /work, /about; not /dev, not under 768 where the mobile gate hides the dock). Prototype with tuning panel: `/dev/proto/nav-head-launch` (dev only).

- Code: `src/components/nav/head-slingshot.ts` (physics, `SLING_DEFAULTS`, the one config), `head-slingshot-host.tsx` (`HeadSlingshot`, mounted by `NavDock` as the dock element itself), `head-slingshot.css`. Production passes no config: no knobs, readout or panel.
- Click or Enter on the head goes home (the link's own behavior; on home it is the no-op it always was). A drag starts past 5px and never navigates.
- Pull the head back on an elastic band, release: it fires opposite to the pull, bounces and rolls (gravity, restitution, drag) and stays where it stops. No auto-return.
- Send it home: click it (no drag), press Esc, or drag it again to relaunch from where it lies. The real slot dims while it is away and keeps its 36px (no layout shift).
- Squash and stretch follow speed and impacts; shipped strength 0.4x (`deformStrength`).
- Route change: the dock lives in the root layout, so one instance persists; a head left away stays where it is on the next page. One clone only.
- Slot marker: the dashed ring is re-measured from the live `.orb-shell` on events (route, resize, scroll, observers) and only until it holds still, never polled at rest (`head-slingshot-slot.ts`), so it sits in the current page's slot after any route change, back/forward or layout move. Head home: no ring. No slot on a page: no ring, head waits.
- States: idle, press, drag, flight, rest (loop stopped), return. Reduced motion: pull capped at 14px, no band or flight, critically damped return, no deformation.
- Resize re-clamps the head inside the window and wakes a resting head. Under 768 the gate hides the clone; it returns on widening. Unmount cleans up the rAF loop and listeners.
- Touch: `touch-action: none` on the head only; the rest of the page scrolls.
- Values and mapping: docs/design-system/motion.md, "Nav head slingshot".
- Empty slot (pf-5lp.48): while the head is away the real link stays in the 36px slot as a button (`aria-label` "Bring the head back", `role="button"`; restored when home). Click, tap, Enter or Space there sends the head home through the same primitive as Esc (`sendHome`): a pull in progress is cancelled, flight and rest spring back, a head already returning ignores it (no double trigger). It never navigates and never closes the reader drawer while the head is away. Pressing the slot never starts a slingshot. With the head home it is the normal Home link.
- Slot hover: the dashed ring firms up (stroke 0.3 to 0.75), a faint ghost disc fills it, it turns one dash period and grows to 1.05; press sinks it to 0.95; `:focus-visible` matches hover. Hover only under `(hover: hover) and (pointer: fine)`; touch keeps the press state only. Reduced motion: contrast change only.
- Scared face (pf-5lp.50): the flying head wears an expression from the phase map `ORB_PHASE_MAPS.combo` (`orb-expression.ts`): pull = cower (worried brows, glance up, shrink, pale, slow wobble), flight = wince ("> <" eyes, squash, shiver), rest/return/idle = neutral. Release hands cower to wince with no neutral frame; wince holds through bounces and relaxes once speed falls under 60 px/s (re-scares over 140). Esc, slot click and route changes land in return/rest/idle, so the face is neutral. The slot orb is always neutral. Reduced motion: static poses, no loops. Dev picker and grid: `/dev/proto/orb-scared`.
