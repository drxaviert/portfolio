# Stressball Orb (`/play/stressball-orb`)

## Route and page

- Play study like `/play/daily-art`: meta in `src/lib/play.ts`, body `content/play/stressball-orb.mdx`,
  `<StressballOrbEmbed />` registered in `work/mdx-components.tsx`. Listed on `/play`.
- Embed (`src/components/play/stressball-orb-embed.tsx`): a real `HomeNav` bar (labelled "Demo navigation") in a
  220px frame, wrapped in its own `HeadSlingshot`. No stage box: its head flies the whole viewport and returns to
  this bar's slot. Links are inert (click swallowed); the theme toggle works.

## One controller

- `head-slingshot-host.tsx` is the only phase machine; one instance per slot (own `useId`, slot, portaled clone,
  ring layer, world body). Ring hover/focus/press cues are per host (`data-away|hover|focus|press`).
- Away rule hides only `.orb-shell > .nav-logo`; the music satellite stays visible on every instance.
- Esc returns every away head (it also closes the drawer, as before).
- Route change away: the embedded host unmounts; its clone, ring layer and world body are removed.
- Below 768 the mobile gate hides the flying head. Reduced motion: 14px pull, no launch.

## Orb world (`src/components/nav/orb-world.ts`)

- Registry of bodies; both heads are viewport-bound. `advanceOrbs(frame, dt)` runs in each awake host's tick
  (first call per rAF frame steps all): 1/240 s substeps, pair test after each, positional correction by inverse
  mass + impulse. Held or reduced bodies are immovable. Hits squash both and wake sleepers. No rAF at rest.

## Known gaps

- A held body pushes with zero velocity; no spin transfer on contact.
- Tapping the head while its bar is scrolled off-screen sends it to the off-screen slot.
- A scroll that carries a bar into a resting head does not wake it.
