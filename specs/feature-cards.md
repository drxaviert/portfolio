# Feature cards

Route: `/` (the homepage carousel and, below 768, the stacked card). Shipped in pf-3x9.45 from the pf-3x9.44 prototype, which still lives at `/dev/proto/feature-cards` (dev only).
Code: `src/components/home/feature-cards/` (feature-cards.tsx, face.tsx, feature-cards.css), a copy of the prototype's own code; covers resolved in `home-screen.tsx`.

## Content
- Cover media in the carousel cards, variant C (bleed), chosen by Dat. A (overlay), B (hover reveal) and the inset small-card mode were rejected.
- Same architecture as the prototype: the faces are portaled into the carousel's empty `.car-content` boxes, so a step never re-renders them and the carousel's step-mode `transition: none` does not reach them. Before hydration each slide server-renders a static stand-in face (poster + title, no video, `face.tsx` FaceFallback); the portal faces replace it in the same commit.
- Covers: `media:<id>` frontmatter covers use their poster (the main card plays the mp4, muted, inline); any other cover is a flat dark frame.
- Main card: media inset 12px (7px below 768) on top and sides, plus a 78px caption strip with the title
  (24px, one line). Media radius 8px at 1440 (5px at 390).
- Non-main slim and peek cards: full-bleed media, no title, no ring, glow or shadow.
- Non-main slim and peek covers are blurred (10px at 1440, 7px at 1024, scaled 1.08) and unblur while the card is hovered or keyboard-focused; the main card is never blurred; touch (`hover: none`) keeps the blur.
- The carousel loops natively; there is no "More work soon" card.

## Actions
- ArrowLeft / ArrowRight step the carousel once focus is inside it (a card link); body focus does nothing.
- Click a peek to step to it.

## States
- Entering main: clip inset, title and edge glow fade in on `--duration-medium-8` /
  `--ease-emphasized-decelerate`.
- Blur: entering main unblurs on `--duration-medium-8`, leaving main blurs in sync; hover/focus unblur on `--duration-medium-2`, both `--ease-emphasized-decelerate`.
- Title leaving main: `--duration-short-2` / `--ease-accelerate`.
- Reduced motion: the transitions are off and the video does not play.
- 390: stacked card only (no carousel), 7px inset on all sides.

## Not verified
- Safari, phones (below 768 the site shows the mobile gate over the stacked card), the light phase, live-drag resize, reduced motion.
