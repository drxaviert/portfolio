# Nav active pill

Route: every page with the nav (Work / Play / About): the top row, or the bottom dock on a phone (`docs/design-system/responsive.md`, "Nav position"). Home shows no pill.

- One opaque pill (`StretchCapsule`) sits behind the nav items and marks the current route (`/work/*` marks Work).
- Click: the pill claims the clicked item at once and flies with the phase picker's stretch-and-snap (`src/components/motion/stretch-flight.ts`: leading edge 180ms, trailing edge waits 120ms then 220ms, no overshoot). The claim clears when the pathname changes. Modified or non-primary clicks do not claim.
- Hover pill (`GlideCapsule`) stacks on top and is hidden on the current item.
- First load / a route that gains an item: placed with no travel. Leaving to home: fades out.
- Reduced motion: no slide; the item keeps its own fill (the capsule layer is hidden).
- Resize re-places the pill; a retarget mid-flight continues from the current edges.
- Procedure: docs/design-system/sliding-indicator.md.
