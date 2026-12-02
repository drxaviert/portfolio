# Task: Prototype 3 orb-integrated player controls (concepts 02, 04, 05) for A/B/C testing

Work in the worktree `C:/Users/Dat/orca/workspaces/portfolio/music-card-vinyl` on branch `feat/music-card-vinyl`, latest commit e1ea8e9. It already has a persistent player store (src/components/player/), the floating pill, and an `?offhome=nav` variant with a separate 28px button and equalizer (commit b41e6df). Dev server runs on 4310.

## Source designs
Paper file "portfolio" (01M6WKV32PWB1CH8KKRGGD5YW2), page **"Orb player — concepts"** (p-M-0), artboards "02 – Progress ring", "04 – Orb + attached pill" and "05 – Satellite". Read exact geometry and states with get_jsx / get_computed_styles. The orb is OrbHead in src/components/home/home-nav.tsx (36px, 16px from the nav's left edge, `--orb-gradient`).

## Build three variants, switched by the dev-only query param `?offhome=`
Make `ring`, `pill-orb` and `satellite` new values next to the existing `nav` and `pill`, using the same persistence mechanism.

Each variant appears only while a track is loaded (playing, or paused after it started). With no track loaded, the nav must be pixel-identical to today. Decide whether the variant should also show on the home route. The designs assume off-home only, but the orb is on every page, so recommend one, implement that, and say which you chose in the report.

1. **ring (02):**
   - A 2px arc in the orb gradient around the orb tracks progress. It sits 2–3px outside the orb and is drawn with SVG stroke-dasharray. Dim it to 45% when paused.
   - While a track is loaded, clicking the orb toggles play/pause, and the glyph shows on hover or focus. When no track is loaded, the orb links home as today.
   - Hold the orb for 500ms to go home mid-track. While holding, show a fill or press cue so the hold is discoverable, and add a tooltip "Click to pause · hold for home".
   - Keyboard: Enter or Space toggles. Navigating home by keyboard needs an alternative: the existing nav Home link is enough, so confirm one exists.
2. **pill-orb (04):**
   - A 32px gradient capsule slides out from behind the orb's right edge. It contains a 3-bar equalizer, the truncated "title – artist" and a pause/play glyph.
   - Use only transform and clip-path for the reveal, with no reflow of other nav items. It overlays them. If it would cover the nav links, cap its width and truncate.
   - The orb always goes home. The capsule toggles play/pause, and its text and title area may also toggle.
   - Collapse it back behind the orb when the track ends or is dismissed. Add no close button unless the design has one.
3. **satellite (05):**
   - A 13px orb-gradient dot sits at the orb's 4 o'clock edge while a track is loaded. It has a tiny pulse while playing (scale or opacity only) and stays static when paused.
   - Hovering or focusing the dot, or the orb, grows the dot to a 24px play/pause button attached to the orb. The orb itself never changes and always goes home.
   - The hit target is at least 24px, using a pseudo-element when the dot is 13px.

## Shared rules
- The glyph is white with no glow. Use only the orb gradient (per phase), and work in all 4 phases.
- Motion uses CSS transitions so it's interruptible. Enter: 200ms cubic-bezier(0.23,1,0.32,1). Exit: 150ms ease-in. Animate only transform and opacity, plus clip-path for the pill. With reduced motion, use opacity only and no pulse or breathing.
- A11y: real buttons with aria-labels like "Pause Get Lucky". Use aria-pressed or label swaps, and keep the existing focus ring. The orb's accessible name must reflect its current action, e.g. "Home" vs "Pause, hold for home".
- The nav is hidden below 768px (mobile gate). Keep that, and note in the report that phones get no control in these variants.
- The current track is the placeholder M7lc1UVf-VE, labelled "Get Lucky / Daft Punk". Leave it as is.

## Rules
- Debug from the root cause: reproduce first, form one hypothesis, make the smallest change. If three fixes fail, stop and report.
- Show evidence before you claim success:
  - `pnpm typecheck`, `pnpm lint`, tests (add visibility and toggle tests per variant) and `pnpm build` all pass.
  - Browser check for each variant: idle nav pixel-identical; play on home → /work → case study → back; toggle from the orb control; ring progress advancing; the hold-for-home in ring; pill truncation; satellite hover grow; 4 phases; reduced motion; keyboard.
- `pnpm build` kills the dev server. Restart it with `pnpm dev:log -p 4310 -H 0.0.0.0` and confirm that localhost and 192.168.2.33 both return 200.
- Make one commit per variant, or one total, with a clear what/why message. No PR or merge.

## worker_done (≤12 lines)
Commits, the three test URLs (localhost and LAN, with `?offhome=`), the home-route decision, collisions, check outputs, server status, and gaps.
