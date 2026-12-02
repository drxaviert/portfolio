# Task: Restyle the vinyl card into the static "Pulled in" V1 player

Worktree: `C:/Users/Dat/orca/workspaces/portfolio/music-card-vinyl`, branch `feat/music-card-vinyl`. You built the vinyl card there (vinyl-card.tsx/.css, vinyl-spin.ts, vinyl-youtube.ts, vinyl-track.ts).

## Keep
- YouTube IFrame playback: lazy-load on hover/focus, nocookie. Keep the loading spinner, the error "Open on YouTube ↗" link, and the Activity guard that keeps hidden home copies from ever playing two audible players. Re-run the / → /work → / ×3 check.
- The card container contract: same slot in home-layout, the sizes 160/220/275×276, `ring-host` + RingLayers hover ring that grows via inset (never transform scale), and cqw scaling.
- Track: the placeholder 5NV6Rdv1a3I "Get Lucky" / Daft Punk. Set the title and artist to match, and read the duration from the player.

## Change: replace the vinyl look with the static player
Source of truth is Paper file "portfolio" (01M6WKV32PWB1CH8KKRGGD5YW2), page p-L-0, artboard **"Static player · Pulled in"**, **row 2 "Pulled in"** (V1 Frosted in Day/Dawn/Dusk/Night). Read exact values with get_jsx / get_computed_styles. The wireframe is node HCM-0.

Layout, top to bottom:
- Album art fills the upper area, radius 8, with an object-fit cover <img> from the i.ytimg.com thumbnail (maxresdefault, falling back to hqdefault).
- The progress bar and the elapsed/total times sit at the base of the art.
- The bottom row has a rounded title/artist well (white 75%, radius 8) next to a round play/pause button.

Card surface ("pulled in"):
- Day/Dawn/Dusk: card background = the page surface token (`--color-surface`, #e5e5e5). No outer shadow. Use `box-shadow: inset 0 0 20px 4px rgb(255 255 255/.95), inset 0 0 6px 0 rgb(255 255 255/.7)`.
- Night: bg = the Night page surface (#0d0d0d), with `inset 0 0 20px 3px rgb(255 255 255/.08), inset 0 0 6px 0 rgb(255 255 255/.05)`.
- Put these in CSS variables per phase, next to the existing phase blocks or scoped to the component. Do NOT change `--shadow-card` for the other home cards.
- Keep 12px padding (scaled) and a 12px radius.

Phase accents for the progress fill and the play button:
- Day #3687D9.
- Dawn #A05AE0 (darkened from #D19EF9 for contrast).
- Dusk #C2621F (darkened from #F0B075).
- Night #FD6850, with a dark play glyph.
- Expose them as component-scoped CSS variables keyed off the existing phase selectors.

Motion, so it's no longer vinyl:
- Remove the slide, spin and vinyl-spin.ts usage. Delete vinyl-spin.ts only if nothing else imports it.
- Press: scale 0.95 over 100ms ease-out.
- Play↔pause icon crossfade with scale 0.9→1 over 150ms.
- Progress fill updates smoothly: transform scaleX on the fill, linear between time updates. That's fine; it's not the card.
- prefers-reduced-motion: no scale, opacity only.
- Hover stays the existing ring only.

Optionally rename the files and component from vinyl-* to now-playing-*. If you do, keep the git history clean (git mv).

## Rules
- Debug from the root cause: reproduce first, form one hypothesis, make the smallest change. If three fixes fail, stop and report.
- Show evidence before you claim success:
  - `pnpm typecheck`, `pnpm lint`, the tests (update the vinyl tests) and `pnpm build` all pass.
  - Check in the browser all 4 phases at 275, 220 and 160; that it plays and pauses; the error state; reduced motion; and the Activity ×3 cycle.
  - Compare against the Paper row 2 values.
- Commit with a clear message whose body covers what changed, why, and the decisions made. No PR, no merge.
- Leave the dev server running with `pnpm dev:log`. Report its port.

## worker_done (≤15 lines)
Commit SHA, the files you changed, the check outputs, what you verified in the browser, the port, and any gaps.
