# Stressball Orb (`/play/stressball-orb`)

DRAFT: ship with the case study. Placeholder copy in `content/play/stressball-orb.mdx` (Dat rewrites).

## Route and page

- Play study like `/play/daily-art`: meta in `src/lib/play.ts`, body `content/play/stressball-orb.mdx`,
  `<StressballOrbEmbed />` registered in `work/mdx-components.tsx`. Listed on `/play`.
- Embed: `src/components/play/stressball-orb-embed.tsx` (+ `.css`): a `.sb-stage` frame, 220px (`--card-h` from 768),
  holding one live orb: the same `GazeOrb` + `ORB_PHASE_MAPS.combo` face as the nav head.

## Stage orb

- Physics is `head-slingshot.ts` (`SLING_DEFAULTS`, `stepReturn`, `launchVelocity`, `classifyPress`...); bounds are the stage
  box (`clientWidth/Height`), body in stage px. Home = stage centre; dashed ring marks it while away.
- Tap an away orb: home. Press and drag (>= `dragThreshold`): slingshot, from home or from where it lies. Esc / Enter / Space: home.
- Resize (ResizeObserver) re-homes an idle orb and wakes a resting one so walls re-clamp it.
- Reduced motion: 14px pull, no launch, critical return, static pose (same as the nav head).

## Orb world (`src/components/nav/orb-world.ts`)

- Registry of bodies `{body, cfg, bounds, origin (viewport offset + CSS zoom scale), active, immovable, integrates, wake}`.
  The nav head registers on mount (active only while away, not while returning); the stage orb always (idle at home is hittable).
- `advanceOrbs(frame, dt)` runs in each awake host's tick (first caller per rAF frame does the work): fixed 1/240 s substeps,
  then circle-circle `resolveContact` per pair (positional correction by inverse mass + impulse, restitution from config,
  0 under `bounceCutoff`). Held or reduced bodies are immovable. Hits squash both along the normal and wake sleepers into flight (wince).
- No rAF when every body sleeps.

## Known gaps

- Stage controller is a compact copy of the nav host's phase machine (kept separate to avoid conflicts); unify later.
- A held body pushes with zero velocity (no pointer-velocity transfer). No spin transfer on contact.
- Contacts are only resolved while some body is in flight; scrolling a stage under a resting nav head does not wake anything.
