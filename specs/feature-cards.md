# Feature cards (prototype)

Route: `/dev/proto/feature-cards` (dev only; `notFound()` in production, so 404 in prod). pf-3x9.44.

## Content
- The full homepage (nav dock, art card, now-playing, carousel) with cover media in the carousel cards,
  variant C (bleed), chosen by Dat. A (overlay), B (hover reveal) and the inset small-card mode were rejected.
- Main card: media inset 12px (7px below 768) on top and sides, plus a 78px caption strip with the title
  (24px, one line). Media radius 8px at 1440 (5px at 390).
- Non-main slim and peek cards: full-bleed media, no title, no ring, glow or shadow.
- The carousel loops natively; there is no "More work soon" card.

## Actions
- ArrowLeft / ArrowRight step the carousel once focus is inside it (a card link); body focus does nothing.
- Click a peek to step to it.

## States
- Entering main: clip inset, title and edge glow fade in on `--duration-medium-8` /
  `--ease-emphasized-decelerate`.
- Title leaving main: `--duration-short-2` / `--ease-accelerate`.
- Reduced motion: the transitions are off and the video does not play.
- 390: stacked card only (no carousel), 7px inset on all sides.

## Not verified
- Safari, phones, the light phase, live-drag resize. Port: `pf-3x9` follow-up issue.
