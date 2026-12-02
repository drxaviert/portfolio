# Emil audit fixes (branch feat/music-card-vinyl @ 899d2a2), worktree C:/Users/Dat/orca/workspaces/portfolio/music-card-vinyl

Verdict: approve with changes. These are owner decisions, so don't change them: white glyph, no glow, inset ring growth, no phone control, placeholder video.

## Medium priority (must fix)
1. **Render storm.** Split the timebar (times, slider, progress) out of NowPlayingCard into a child component that subscribes with usePlayer. Switch the card itself to usePlayerStatus, so Image, the title well and the button stop re-rendering about 4 times a second and on every pointermove (now-playing-card.tsx:62).
2. **Slider keyboard.** In onScrubKeyDown, add ArrowUp and ArrowDown, matching ArrowRight and ArrowLeft (±5s).
3. **Slider hit area.** Make it at least 40px tall in now-playing-card.css:140-145. Leave the visual bar and its clipping unchanged.
4. **Satellite hit area.** Make it at least 40px using a ::before that extends outward only (right and bottom), so it never covers the Home orb's hit area (orb-player.css:52-68).
5. **Touch hover.** Gate the .orb-shell:hover grow selectors behind @media (hover: hover) and (pointer: fine). Keep :focus-within ungated (orb-player.css:134-149).
6. **Player leak.** In player-store.ts fail(), call destroy() on the failed handle before nulling it, so retries stop leaking YT listeners and timers.
7. **Catch theatre.** Remove about 11 empty or comment-only try/catch blocks in player-store.ts. Make the YouTubeHandle methods no-ops when the player isn't ready (or use one small safe() helper), and delete the narrating comments.
8. **Thumb transition.** The thumb animates `left` (a layout property). Move it with transform: translateX, or drop the thumb transition and keep the fill's clip-path transition (now-playing-card.css:177-195).

## Low priority (also fix; each is small)
9. **Spinner.** Always render it and toggle data-visible, so it fades in and out (now-playing-card.tsx:336-343).
10. **Pulse.** Run the pulse only while the satellite is visible: .orb-satellite[data-visible="true"] .orb-sat-dot[data-playing="true"]::after.
11. **Redundant aria-hidden.** Drop aria-hidden={!active}, because inert already covers it (orb-satellite-control.tsx:310-312).
12. **Satellite press.** Add :active scale(0.96) press feedback to the satellite. Make tab order follow the visual order (Home orb, then satellite) if a DOM reorder doesn't break the layout; otherwise leave it and say why.
13. **Card labels.** Label the card group aria-label="Now playing". In the error state, the button's label should say it retries, e.g. "Retry playing …".
14. **Colour token.** Replace the hard-coded #fff in orb-player.css with --palette-neutral-50.
15. **Duration tokens.** Replace literal durations with the existing duration tokens from globals.css or motion.md, where a matching token exists.
16. **Comments.** Remove the comment duplicated between the tsx and css, the stale header in now-playing-youtube.ts, and the test-only "synthetic environments" justification.
17. **/dev prefix.** Move the hard-coded /dev prefix in nav-orb.tsx:251 into a named constant.
18. **Scrub cancel.** Merge finishScrub and onScrubLostPointerCapture into one function. On pointercancel, discard the preview instead of seeking.
19. **Dead code.** Delete the YouTubeState object, which is built but never used (now-playing-youtube.ts).

## After the fixes
Add a "Now-playing card & satellite" section to docs/design-system/motion.md. Cover the press 0.95/0.96, icon crossfade 150ms, slider track 2→4px scaleY 150ms, thumb, fill, satellite grow 13→24 + pulse, enter 200ms cubic-bezier(0.23,1,0.32,1), exit 150ms ease-in, and reduced-motion behaviour, using the final values.

## Rules
- Debug from the root cause, one hypothesis at a time, smallest change. If three fixes fail, stop and report.
- Show evidence before claiming success: typecheck, lint, tests (add tests for the ArrowUp/Down keys and for the cancel discarding the preview), and build all pass.
- Check in the browser:
  - The React Profiler or a render count shows the card no longer re-renders on ticks.
  - The slider and satellite hit areas measure at least 40px.
  - Playback continues across / → /work → study → /, with one iframe.
  - All 4 phases and reduced motion.
- After `pnpm build`, restart `pnpm dev:log -p 4310 -H 0.0.0.0`. Confirm localhost and 192.168.2.33 return 200.
- Make clear commits with what and why. No PR, no merge.
- In worker_done (≤10 lines): commits, each fix number marked done or skipped with the reason, the render-count evidence, the checks, and the server status.
