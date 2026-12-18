# Stressball Orb (`/play/stressball-orb`)

DRAFT: ship with the case study. Placeholder copy in `content/play/stressball-orb.mdx` (Dat rewrites).

## Route and page

- Play study like `/play/daily-art`: meta in `src/lib/play.ts`, body `content/play/stressball-orb.mdx`,
  `<StressballOrbEmbed />` registered in `work/mdx-components.tsx`. Listed on `/play`.
- Embed (`src/components/play/stressball-orb-embed.tsx`): a real `HomeNav` bar (same bar, orb head, tooltip,
  music satellite, theme toggle) centred in a 220px frame (`--card-h` from 768), wrapped in its own `HeadSlingshot`.
  No stage box: its head flies the whole viewport and returns to this bar's slot (slot tracker follows the live rect).
- Links in the embedded bar are inert (click swallowed); the theme toggle works.

## One controller

- `head-slingshot-host.tsx` is the only phase machine; one instance per slot (own `useId`, slot, portaled clone,
  ring layer, world body). Tap vs drag, edge drag, expressions, spin gate, round at rest, empty-slot reset and the
  satellite are shared. The ring's hover/focus/press cues are written per host (`data-away|hover|focus|press`).
- Esc returns every away head (each host listens). Esc also closes the drawer, as before.
- Route change away: the embedded host unmounts; its clone, ring layer and world body are removed.
- Below 768 the mobile gate hides the flying head, as for the site nav. Reduced motion: 14px pull, no launch.

## Orb world (`src/components/nav/orb-world.ts`)

- Registry of bodies `{body, cfg, bounds, origin, active, immovable, integrates, wake}`; both heads are viewport-bound.
- `advanceOrbs(frame, dt)` runs in each awake host's tick (first call per rAF frame steps all): 1/240 s substeps, pair
  test after each, positional correction by inverse mass + impulse with config restitution (0 under `bounceCutoff`).
  Held or reduced bodies are immovable. Hits squash both along the normal and wake sleepers (wince). No rAF when all rest.

## Known gaps

- A held body pushes with zero velocity; no spin transfer on contact.
- Tapping the head while its bar is scrolled off-screen sends it to the off-screen slot (it leaves the window).
- A head at rest is not woken by a scroll that carries a bar into it (nothing advances while all sleep).
