# Task: Finish the "keep only satellite" cleanup (resume)

Worktree: `C:/Users/Dat/orca/workspaces/portfolio/music-card-vinyl`, branch `feat/music-card-vinyl`, HEAD ab44753. An earlier worker started this cleanup and crashed (the OpenCode server was unavailable). Its partial changes are **uncommitted in the worktree**. Don't reset or stash them. Run `git status` and `git diff`, check what's already done, and finish the rest.

## Goal
Dat chose the **satellite** (concept 05) as the off-home player control: a 13px orb-gradient dot on the nav orb that grows into a 24px play/pause button. Make it the only off-home behaviour.

1. Satellite becomes the only off-home behaviour, with no query param. Remove the ring, pill-orb and nav-control variants, the floating mini-pill, the `?offhome` switch and its persistence, and the ring's hidden Home chip: components, CSS, and tests. NavOrb keeps only the satellite logic.
2. Remove the `?surface=pulled` switch and the pulled-in CSS. Flat is the only card surface.
3. Delete dead code, exports and unused CSS variables. Grep to confirm nothing references them any more. Leave the TrackerWidget files untouched.
4. Keep the persistent player store and provider, the now-playing card, the seek slider and the satellite.

## Verify (show evidence before you claim success)
- `pnpm typecheck`, `pnpm lint`, tests and `pnpm build` all pass. Delete the tests for removed variants and keep or adjust the rest.
- In the browser: play on / → /work → a case study → /, with the satellite working. Check that the idle nav is pixel-identical, all 4 phases, reduced motion, and that only one YouTube iframe exists.
- `pnpm build` kills the dev server. Restart it with `pnpm dev:log -p 4310 -H 0.0.0.0`, then confirm that http://localhost:4310 and http://192.168.2.33:4310 both return 200.
- Debug from the root cause: reproduce first, form one hypothesis, make the smallest change. If three fixes fail, stop and report.

Commit as `refactor(player): keep only the satellite off-home control`, with a body explaining what and why. No PR, no merge.

## worker_done (≤8 lines)
Commit SHA, lines removed, the remaining feature file list, the check outputs, and server status.
