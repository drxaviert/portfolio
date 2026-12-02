# Task: Build the card cohesion directions as switchable prototypes

Worktree: C:/Users/Dat/orca/workspaces/portfolio/music-card-vinyl. Branch: feat/music-card-vinyl. HEAD: 774b60c.
Card files: src/components/home/now-playing-card.tsx and .css, and src/components/player/player.css.

## Why
Dat said the card's parts feel "different and smashed together". A design audit found these causes:
- Four shapes: an 8px art, an 8px grey well, a 48px circle, and a shapeless fade.
- Three or four surface tones.
- The timebar overlays the art instead of sitting with the controls.
- Spacing mixes 12px and 8px.
- The 48px disc is too heavy for the 12–14px type.
- The medium-weight elapsed time competes with the title.

## Build these behind a dev-only switch `?card=` (keep today's look as the default `current`)
Use the same mechanism as the earlier `?surface`/`?offhome` switches: a data attribute on the card plus CSS. Production ignores it. Persist the value across client navigation. Any structural DOM differences must stay minimal; prefer a single DOM that CSS can restyle.

- **a — Open strip.** Remove the well's background, radius and padding. Title and artist sit directly on the card, aligned flush with the art's left edge. The button is 40px, flush with the art's right edge. Centre title and artist vertically against the button. The timebar stays overlaid on the art as it is today.
- **b — Progress band.** Take the timebar out of the art and make it its own static flex row under the art: elapsed, then a bar (flex:1, 2→4px on hover), then total, with an 8px gap. Delete the fade gradient, `--now-playing-fade` and the 1px art clip hack. The art keeps all four 8px corners. All vertical gaps are 8px. Keep the well and the 48px button as they are today.
- **c — Capsule.** The well becomes a 48px pill: radius 24, `padding: 4px 4px 4px 16px`, surface-container. It contains the title, artist and a 40px button inset 4px, so the radii are concentric. Remove the fade. The timebar stays on the art.
- **ab — Recommended combo.** Combine a and b: no well, the timebar as its own row, a 40px button, a uniform 8px rhythm, and two tones only (card and art).

Shared across all variants:
- Elapsed and total times are font-normal tabular-nums in on-surface-variant. The title is the only semibold text, on-surface. Use DS tokens only.
- Keep: the orb gradient on the button and fill, the white glyph, no glow, the flat card, 12px padding and 12px radius, and the art → progress → title + play order.
- Keep the scrub slider's hit area at ≥40px, recomputing its position for b and ab.
- Everything must work at 275, 220 and 160 in all 4 phases. At 160, step down DS sizes only, and keep text at 12px minimum.

## Rules
- Debug from the root cause, one hypothesis at a time, with the smallest change. If three fixes fail, stop and report.
- Show evidence before you claim success:
  - `pnpm typecheck`, `pnpm lint`, the tests (add one test per variant attribute) and `pnpm build` all pass.
  - In the browser, check each variant at 275/220/160 in Day and Night, and confirm that play, scrub and the slider keys still work.
  - Confirm `current` is unchanged.
- `pnpm build` kills the dev server. Restart it with `pnpm dev:log -p 4310 -H 0.0.0.0` and confirm that localhost and 192.168.2.33 both return 200.
- Make a clear commit with what and why. No PR or merge.

## worker_done (≤8 lines)
Commit, the five test URLs on both hosts (`?card=current|a|b|c|ab`), check results, server status, and any variant that didn't work at 160 and why.
