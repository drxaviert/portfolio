# Task: Polish the now-playing card on feat/music-card-vinyl

Worktree `C:/Users/Dat/orca/workspaces/portfolio/music-card-vinyl` (you built it; latest commit 89dc50b, flat surface default). Dev server on 4310.

## 1. Orb gradient on the play button and progress fill
- Use the same gradient as the site's **orb**. Find it in the repo: grep `src/` for orb, horizon, glow, `--horizon-ring-glow` and the nav "Head"/avatar orb. Find the gradient or colour stops the orb actually renders with per theme phase (Day/Dawn/Dusk/Night). If it's a shader, find its uniform colours and reproduce them as a CSS gradient.
- Reuse the existing tokens or variables. Don't hardcode a copy if a variable exists. If none exists, add component-scoped variables with a comment pointing to the source file:line.
- Play/pause button: fill it with the orb gradient. The glyph must keep ≥4.5:1 contrast on the gradient in every phase; choose a white or dark glyph per phase and verify it.
- Progress fill: the same gradient. Since the fill scales with scaleX, the gradient would squash, so use a fixed-width gradient layer revealed by clip/mask, or set background-size to the full track width. The colours must not stretch as progress changes.
- This replaces the per-phase flat accents (#3687D9 / #A05AE0 / #C2621F / #FD6850).

## 2. Light-mode border glitch
Dat's screenshot shows a thin light or white line or gap along the bottom curved edge of the artwork, right under the progress bar and times. It's visible in light mode.
- Reproduce it at 275, 220 and 160 in Day before you fix anything.
- Likely causes: a sub-pixel gap between the art img and its rounded container, an inset shadow or ring bleeding, `overflow: hidden` + radius antialiasing against a different background, or cqw rounding.
- Find the root cause and make the smallest fix, for example one clipping parent with the radius, the background colour matched under the img, or `isolation`/`will-change` removed. Don't hide it by adding a border. Verify it's gone at all 3 sizes and in all 4 phases, and check `?surface=pulled` too.

## 3. Interactive progress bar (scrubbing)
Follow emil-design-eng / gestures principles.
- Element: `role="slider"` with aria-valuemin 0, aria-valuemax = duration, aria-valuenow, aria-valuetext "1:24 of 4:09", and an aria-label "Seek".
- Keyboard: ←/→ moves ±5s, Home/End go to the start/end, PageUp/PageDown move ±10%. It must be focusable, with the site's existing focus ring.
- Pointer:
  - Click to jump.
  - Drag with pointer capture.
  - The elapsed time follows the drag live.
  - Call the YouTube `seekTo` on release. During the drag, use `seekTo(t, false)` throttled, or just update the UI and seek once on release.
  - Don't let playback updates fight the drag: ignore currentTime polling while dragging.
- Affordance:
  - The track grows from 2px to 4px tall on hover/focus of the bar, using transform scaleY, not height, so there's no layout shift. Duration is 150ms ease-out.
  - A 10–12px thumb at the playhead appears on hover/focus/drag, also with the orb gradient.
  - The hit area is ≥24px tall via a pseudo-element; the visual bar stays thin.
- Touch: the thumb is always visible on `(hover: none)`. Use `touch-action: none` on the bar only.
- Works before playback: scrubbing while idle seeks, and starts the lazy YouTube load if needed.
- Reduced motion: no scale animation; states switch instantly.
- The rest of the card stays hover-only. Clicking the bar must not trigger anything else.

## 4. Text must follow the design system
- Read `docs/design-system/typography.md` and the `@theme` type scale in `src/app/globals.css` (text-xs 12px … text-title).
- Every text element uses DS tokens or classes only, with no arbitrary px or tracking: the title, artist, elapsed/total times and the "Open on YouTube" link. Times use tabular-nums. Colours are on-surface / on-surface-variant.
- At smaller card sizes, text may only step down the DS scale. Don't use free cqw font sizes; if cqw is used, clamp it to DS steps, or use container queries that switch between DS classes.
- List each text element with its final token in the report.

## Rules
- Debug from the root cause: reproduce first, form one hypothesis, make the smallest change. If three fixes fail, stop and report.
- Show evidence before claiming success: `pnpm typecheck`, `pnpm lint`, tests (add tests for slider keyboard behaviour and aria values), and `pnpm build` must pass. In the browser, check all 4 phases × 275/220/160 for the gradient, the glitch being gone, scrubbing (mouse drag, click, keyboard, touch emulation) and reduced motion. Re-run the / → /work → / ×3 audio check.
- Commit with clear messages (what/why/root cause for the glitch). Separate commits per item are fine. No PR, no merge. Keep the dev server on 4310.

## worker_done (≤15 lines)
Commits, the orb gradient source file:line plus the stops per phase, the glitch root cause, the slider behaviour, the text token list, the check outputs, and any gaps.
