# Task: Keep music playing across page navigation, with a floating mini-player off-home

Worktree `C:/Users/Dat/orca/workspaces/portfolio/music-card-vinyl`, branch `feat/music-card-vinyl` (latest 68c6c52). You built the now-playing card there.

## 1. One persistent player for the whole app
- Move the hidden YouTube IFrame player and its state out of the home card into a single client provider mounted in the root layout (`src/app/layout.tsx` or the existing root client shell). It must sit above every route, so navigation never unmounts it.
- State: status (idle/loading/playing/paused/error), currentTime, duration, track. Expose it through a small external store (`useSyncExternalStore`) so the time ticks don't re-render the whole tree. Actions: play, pause, toggle, seek.
- Keep lazy-loading. Don't load the YouTube API on page load; load it on the first hover/focus/press of any player control.
- The home card (and every hidden Activity copy of HomeScreen, both / and /work) becomes a pure view over the shared store. Remove the old "pause when hidden" logic. There's now exactly ONE iframe, so two audible players are impossible by construction. Verify there is only one iframe in the DOM, ever.
- Playback must continue on every client-side navigation: / ↔ /work ↔ /work/[slug] (intercepting route / drawer reader) ↔ any other route. A full reload may stop it; that's acceptable.

## 2. Floating mini-player (visible only when the home card is not on screen)
- It shows when the track is playing or paused-after-starting AND the user is not on the home route.
- Pill docked bottom-right, sitting above the page with a 16px inset from the edges (safe-area aware), with its z-index under the nav and drawer overlays. Check it doesn't cover the work drawer's controls. If it collides with the drawer or reader UI, dock bottom-left instead and note it.
- Contents, left to right: cover thumbnail (32px, radius 4), title (DS text-xs or text-sm, font-semibold, truncated with ellipsis) over artist (text-xs, on-surface-variant), the same orb-gradient play/pause button (white glyph, no glow, ~32px), and a 2px progress line along the pill's bottom edge using the orb gradient. The progress line is read-only. Also add a small × close button that pauses and dismisses.
- Surface uses the card system: surface-container-low, `--shadow-card`, no border, radius 12 (the pill height is ~48, so 12 is fine), 8px padding, 4px-grid spacing. It must work in all 4 phases.
- Clicking the cover or the title navigates to "/" (the home card). The rest of the pill doesn't navigate.
- Motion:
  - Enter: translateY 8px→0 + opacity, 200ms, cubic-bezier(0.23,1,0.32,1).
  - Exit: 150ms ease-in.
  - Use CSS transitions so it's interruptible.
  - No enter animation on the first paint of a reload.
  - Reduced motion: opacity only.
- A11y: `role="region"`, aria-label "Now playing". The buttons have labels. It's in the natural tab order. It never steals focus.
- Use DS tokens only for text, colour and radii.

## Rules
- Debug from the root cause: reproduce first, form one hypothesis, make the smallest change. If three fixes fail, stop and report.
- Show evidence before claiming success:
  - `pnpm typecheck`, `pnpm lint`, tests and `pnpm build` must pass. Add tests for the store and for mini-player visibility.
  - Browser checks:
    - Start on /, navigate to /work, open a case study and close it, and audio continues the whole time with currentTime advancing.
    - Exactly one iframe in the DOM.
    - Back on /, the card shows the correct time and state, and the mini-player is hidden.
    - Pause from the mini-player, then resume from the card.
    - Seek on the card, then go off-home, and the mini-player reflects it.
    - Check the × dismiss, all 4 phases, mobile width 375, and reduced motion.
- NOTE: `pnpm build` rewrites .next and kills the running dev server. Restart it afterwards with `pnpm dev:log -p 4310 -H 0.0.0.0` and confirm both http://localhost:4310 and http://192.168.2.33:4310 return 200.
- Commit with a clear what/why message. No PR or merge.

## worker_done (≤12 lines)
The commit, the provider location, the iframe-count evidence, the nav routes tested, where the mini-player docks and any collisions, the check outputs, the server status, and any gaps.
