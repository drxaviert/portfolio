# Handoff: Vinyl "Now playing" music card (2026-11-22 → 23)

## Goal
Replace the GitHub tracker in the home page's top-left card with an interactive vinyl music player. A visitor plays a YouTube music video (「不停的」 Official Music Video). The inspiration was the atom63.io "Now playing" card. It renders client-side, so its markup couldn't be read.

## Decisions
- Out of 8 Paper mocks, Dat picked **07 Vinyl / spinning disc**. (The leads I recommended, 04 ticker and 06 waveform, were not chosen.)
- I wrote the motion spec and Dat accepted the storyboard: rest → hover peek 8px/200ms → press 0.95/100ms → slide-out 450ms (0.23,1,0.32,1) → spin-up to 33⅓rpm over 600ms → playing (1.8s/rev, progress arc) → pause coasts 800ms → resume 400ms → end, 300ms wait, slide home 400ms (0.77,0,0.175,1). Edge states: loading spinner after 1.5s, error shows "Open on YouTube ↗", reduced motion uses a 150ms crossfade, Night adds a disc rim.
- Playback uses the hidden YouTube IFrame API (nocookie), lazy-loaded on hover/focus. YouTube gives no audio data, so all motion is decorative.
- The build reuses the tracker's card container and sizes (160/220/275×276). Scaling uses cqw, not transform scale (PR #94). TrackerWidget is kept and only swapped out.

## Paper (file "portfolio" 01M6WKV32PWB1CH8KKRGGD5YW2)
- Page "Music card — explorations": 8 artboards, with 07 = the chosen card.
- Page "Music card — vinyl storyboard": Rows A/B/C, 13 frames. Open nit: the slide-out ghost is faint and the slide is only about 30px. Dat hasn't commented.
- Page "Music card — inspiration": 49 Mobbin items in 7 pattern boards. **Mobbin image URLs expire in about 30 days.** Offer to re-host them.
- Mobbin collection: https://mobbin.com/collections/8ab86a64-333f-4c77-bd6c-22c3477a8033 (49 items, iOS and web only)

## Current state
- **Build in progress:** a DeepSeek OpenCode worker, dispatch `ctx_984a318a56b4`, task `task_12347adc6418`, run `run_a880bc241269`.
- **Worktree:** `C:/Users/Dat/orca/workspaces/portfolio/music-card-vinyl`, branch `feat/music-card-vinyl`.
- **Full brief:** docs/handoffs/2026-11-23-music-card-vinyl-brief.md.
- **Worker constraints:** commit only; no PR or merge until Dat reviews. The worker leaves the dev server running and reports its port.
- **Video ID:** the worker may use a placeholder `TODO_VIDEO_ID`. Ask Dat for the real YouTube link.

## Build result (2026-11-23)
- The prototype is done at commit 5ef4bbf on feat/music-card-vinyl. It's 10 files, about 1.8k lines, in src/components/home/vinyl-*.
- Typecheck, lint, 627 tests and the build all pass, according to the worker. The worker also checked it in the browser: all phases, the 160/220/275 sizes, and the Activity 3-cycle.
- It's running on dev server port 4310.
- The video is a placeholder, 5NV6Rdv1a3I (Get Lucky). Its length is 4:09, while the design shows 3:48. Swap in the real ID in vinyl-track.ts.
- Known gap: under reduced motion, the art's position snaps instead of crossfading.
- Status: waiting on Dat's review.

## Static player designs (2026-11-23)
- Dat drew a wireframe for a *static* player, node HCM-0, plus a style inspiration, node HKX-0. Both are on page p-L-0.
- Rule: padding 12px, radius 12px, with inner radii nested to match.
- A DeepSeek worker is building 5 variations, dispatch `ctx_e1e51c6f86fd`. The brief is at scratchpad/static-player-brief.md, so copy it here if it's needed.

- 5 versions were built and are on page p-L-0: V1 Frosted (HKY-0), V2 After hours (HKZ-0), V3 Cover first (HL0-0), V4 Transport (HL1-0), V5 Type first (HL2-0).
- Dat commented on both V1 and V2: "try using real album and accent color of the phase of the day".
- Iteration is in progress, dispatch `ctx_82b1025423cd`. It uses the Get Lucky cover with the Day, Dawn, Dusk and Night accents from globals.css, laid out as a 2×4 grid on the new artboard "Static player · Iteration – phases". The brief is in docs/handoffs/2026-11-23-static-player-iter-brief.md.
- DONE: the board "Static player · Iteration – phases" is built with the real Get Lucky art. Accent colours by phase: Day #3687D9, Dawn #D19EF9, Dusk #F0B075, Night #FD6850. For the progress fill and play button, Dawn uses #A05AE0 and Dusk uses #C2621F, because the raw tokens only reach about 2:1 contrast. Night uses a dark glyph. V1 and V2 converge at Night. Opus has NOT visually reviewed it; the image budget was hit.
- Dat asked about a "pulled in" card. The reference is Paper node HTZ-0: the card uses the page grey with an inset white glow on all four edges, no light direction and no outer shadow. Proposal for Day: `inset 0 0 20px 4px rgb(255 255 255/.95), inset 0 0 6px 0 rgb(255 255 255/.7)` on `--color-surface`. For Night: the same at .08/.05, an estimate that may need a stronger rim. Next: mock it as a "Pulled in" row on the phase grid and compare it with the current shadow.
- **2026-11-23 decision:** Dat picked the static V1 "Pulled in" design (row 2) and wants the vinyl prototype restyled on the same branch, keeping its playback logic. Dispatched build worker `ctx_0a30ea0ed812` (a follow-up of ctx_984a318a56b4) with the brief at docs/handoffs/2026-11-23-static-player-build-brief.md.
- DONE 4791c3b: static Pulled-in player. Files renamed now-playing-*, vinyl-spin deleted. The worker reported typecheck, lint, 629 tests and build all passing. Running on port 4310. Gaps: the rim is a fixed 20/4px at all sizes, so it's strong at 160. Awaiting Dat's review, then PR + merge.
- Dat asked to try the FLAT design, meaning row 1 "Current": a white surface-container-low card with the standard --shadow-card and no rim. Dispatched worker `ctx_9f011ddf14ab`. Flat becomes the default; `?surface=pulled` keeps the pulled-in look for an A/B comparison.
- DONE 89dc50b: the flat surface is now the default. `?surface=pulled` is a dev-only switch that shows one flat frame before it switches. The worker reported all checks passing, with 631 tests. Waiting for Dat to choose flat or pulled. Once he has, remove the switch, open the PR, merge, and clean up the worktree.
- Dat chose FLAT. Polish round dispatched as `ctx_62558568bd85`, brief at docs/handoffs/2026-11-23-player-polish-brief.md. It covers: the orb gradient on the play button and progress bar, the light-mode line at the bottom edge of the art, a seekable slider for the progress bar, and text on DS tokens. Once that's approved, remove the ?surface switch.
- DONE: ad0873a (art-edge glitch) and ab576ed (orb gradient via `--orb-gradient` globals.css:162, seek slider, DS type). Uses a dark #0d0d0d glyph (white fails contrast). The worker reported all checks passing, with 632 tests. Next: Dat reviews. Once approved, remove the ?surface switch, log the motion and slider spec in docs/design-system/motion.md, then PR, merge, and clean up.
- DONE 68c6c52: white glyph (Dat's choice, contrast 1.5–2.9:1 recorded), no button glow, title font-semibold. Dev server running on 4310, started by the worker. Note: `pnpm build` kills a running dev server.
- Persistent playback: one root-level player plus a floating mini-player off-home, dispatched as `ctx_81dc994f95da` (brief: docs/handoffs/2026-11-23-persistent-player-brief.md). Queued after it: a nav-control variant for an A/B, switched with `?offhome=nav`, default `pill`.
- DONE:
  - c42b7a9: the persistent player. Provider in src/components/player/, mounted in layout.tsx. Exactly 1 iframe. The pill sits bottom-right at ≥1024 and bottom-left below that.
  - b41e6df: the `?offhome=nav` variant. The control sits left of the nav run. The nav is hidden below 768, so this variant doesn't show on phones.
  - The worker reported 662 tests passing.
  - Waiting on Dat's A/B pick. After that, remove the losing variant and both ?surface and ?offhome switches, log motion.md, then PR, merge and clean up.
- FIX e1ea8e9: Get Lucky (5NV6Rdv1a3I) returns YouTube error 150 on the LAN origin but plays on localhost. The block is set by the video's owner, not by our code; the pre-refactor build failed the same way. The placeholder is now M7lc1UVf-VE, the IFrame API demo, at 22:24. **The real track must be tested on a preview or production domain before merging**, because label-owned videos often block embeds.
- Dat picked the NAV variant but wants it integrated with the head orb. 6 Paper concepts were dispatched as `ctx_823c96aa0b29` to the page "Orb player — concepts" (brief: docs/handoffs/2026-11-23-orb-player-brief.md).
- DONE: 6 orb concepts are on page p-M-0. Orb: 36px, 16px from the nav's left edge. Concepts: 01 face→glyph and breathes, 02 progress ring, 03 EQ inside the orb, 04 pill slides out, 05 satellite dot, 06 groove record. Waiting for Dat to pick; Opus hasn't looked at them visually.
- Dat asked to prototype concepts 02, 04 and 05. Dispatched as `ctx_68aa6d045ccb`, reachable via `?offhome=ring|pill-orb|satellite`. Brief: docs/handoffs/2026-11-23-orb-player-build-brief.md.
- DONE ab44753: three variants behind `?offhome=ring|pill-orb|satellite`, shown off-home only. The nav logo is now NavOrb. Ring added a hidden keyboard "Home" chip. The worker reported 675 tests passing; server on 4310. Waiting for Dat's pick. Then remove the losing variants (including the nav and pill switches) and the ?surface switch, write up motion.md, test the real track on a Vercel preview, and open a PR → merge → cleanup.
- **Dat picked SATELLITE.** Cleanup dispatched as a follow-up of ctx_68aa6d045ccb: remove every other variant plus the ?surface and ?offhome switches. NEXT: run an Emil-skill audit (emil-ui-review, review-animations, emil-touch-and-accessibility, emil-performance) on the `main...feat/music-card-vinyl` diff with a Sonnet subagent, which can run skills; DeepSeek can't. Send fixes to the worker, then write up motion.md, test the real track on a preview, and do PR → merge → cleanup.
- The cleanup worker crashed on an OpenCode server error, leaving partial changes uncommitted. The resume runs as `ctx_c9f7d51649dd`; brief: docs/handoffs/2026-11-23-satellite-cleanup-brief.md. The stale task task_edf5d7d82ed0 is left dangling.
- 899d2a2: satellite-only cleanup (-1,973 lines, 645 tests). The Emil audit came back "approve with changes": no High, 8 Med, 11 Low. Fixes and the motion.md entry were dispatched as `ctx_8227f96dfb88`; the fix list is in docs/handoffs/2026-11-23-emil-audit-fixes.md. Next: test the real track on a Vercel preview, then PR → merge → cleanup.
- Dat feedback, queued to `ctx_8227f96dfb88` after the audit fixes:
  1. After pause→play the satellite stays at 24px. It should collapse to the 13px dot, using :focus-visible and suppressing hover until the pointer leaves.
  2. Its enter/exit when returning home must use the site's standard motion tokens from motion.md.
- DONE:
  - 1b19d05: all 19 audit fixes.
  - 3d85fd0: satellite collapses on resume (root cause: :focus-within).
  - Satellite timing uses the Day-phase-row tokens: in --duration-long-1 400ms + emphasized-decelerate; out --duration-medium-1 240ms + accelerate.
  - The worker reported 652 tests passing, hit areas ≥40px, and motion.md updated.
  - Remaining: Dat sign-off, the real track ID tested on a Vercel preview, then PR → merge → cleanup.
- Bug: on return to home, the satellite is still visible after the nav settles. Fix dispatched as `ctx_5b6c4ecc6b35`: the exit should start with the nav move and finish before it settles.
- DONE aeadb50: the satellite exit is triggered by data-nav-leaving with 100ms --duration-short-1 ease-in and is gone before the nav settles. The worker reported 653 tests passing.
- Next: review the grid, then resolve Paper comment threads c-0jnqwa and c-22jx51 with set_comment_thread_status.

## Gotchas
- Activity/cacheComponents keeps hidden HomeScreen copies alive, so there must never be two audible players. Test / → /work → / three or more times.
- OpenCode `--model` needs an existing worktree. Create it with `orca worktree create` first, then pass `--worktree path:<dir>`.
- `orca orchestration worker-start` cannot take `--worktree new-child` together with `--model`.

## Next steps
1. When the worker reports, review the diff and its check output. Give Dat both localhost and http://192.168.2.33:<port>.
2. Dat tests the timing and feel, then iterates via `orca orchestration send --to dispatch:ctx_984a318a56b4`.
3. After approval, open the PR, merge, and push (auto-merge rule). Log the motion spec in docs/design-system/motion.md. Clean up the worktree.

## 2026-11-23 late: cohesion audit + pending
- DONE 774b60c: the satellite ring uses --surface-container-low, matching the nav fill in every phase.
- Cohesion audit: Dat felt the card's parts were "different and smashed together".
- Diagnosis:
  - The card mixes 4 shapes (art, well, circle and fade) and 3-4 tones.
  - The timebar overlays the art instead of sitting with the controls.
  - Spacing mixes 12 and 8.
  - The 48px disc is too heavy for the type.
  - The medium-weight elapsed time competes with the title.
- Directions: A open strip (no well, 40px button), B progress band (timebar becomes its own row under the art, no fade, 8px rhythm), C capsule pill.
- Recommendation is A+B. Its fix list:
  1. Delete --now-playing-fade, the timebar gradient and the art clip hack.
  2. Move NowPlayingTimebar out of .now-playing-art as a sibling.
  3. The timebar is a static flex row: elapsed, bar (flex:1), total, gap 8.
  4. All vertical gaps are 8px via gap on .now-playing-body.
  5. Remove the well's bg, radius and padding.
  6. Button is 40px, aligned to the art's right edge.
  7. Times are font-normal on-surface-variant; the title is the only semibold.
  8. Recompute the scrub hit-area inset.
  9. Verify 275/220/160 in Day and Night.
- Dat asked to "try all 3". Building `?card=current|a|b|c|ab` live switches, dispatched as `ctx_d24b7685cd35`. Brief: docs/handoffs/2026-11-23-card-cohesion-ab-brief.md. Next: Dat picks, then strip the switch, then the real track on a Vercel preview, then PR → merge → cleanup.
- DONE 4956594: `?card=current|a|b|c|ab` is live on port 4310. The worker reported 657 tests passing. Waiting on Dat to pick a card.
- Dat picked card **B** and gave the real track: https://www.youtube.com/watch?v=ZgCjWE9IqWU. Dispatched as `ctx_1bb11f4234f7`: make B the only card design, remove the ?card switch, set the video ID plus the oEmbed title and artist, and test playback on both origins. If it fails with error 150, report it and do not fall back to another video. Next: a Vercel preview test of the real domain, then PR → merge → cleanup.
- DONE c6f07cb (B is the only card) and 9a91309 (track "Door to the Cosmos" by Chihei Hatakeyama, ZgCjWE9IqWU, 6:15; plays on localhost and the LAN, no error 150). The worker reported 653 tests passing. Next: Dat approves, then a Vercel preview test of the real domain, then PR → merge → cleanup (memory: auto-merge-after-approval, cleanup-after-merge).
- The seek thumb ring should match the card surface, same rule as the satellite. Dispatched as `ctx_ab7f03050db4`.
- DONE dd4a434: the seek thumb ring uses --surface-container-low. Next: Dat approves, then a Vercel preview test, then PR → merge → cleanup.

- Bigger play/pause glyph was sent to `ctx_ab7f03050db4` (follow-up). Paper concepts for ambient gradient art to replace the album art: brief docs/handoffs/2026-11-23-ambient-art-brief.md, new page "Music card — ambient art".
- DONE 1e1fa60: glyph is 41.667% of the button (20px at 275). The Paper ambient-art worker `ctx_21a7cd2e9891` is still running.
- DONE: 6 ambient-art concepts on page p-N-0 "Music card — ambient art" (mesh aura, horizon, nebula, aurora, breathing orb, frosted light). Waiting on Dat to pick. NOTE: two stray 251x172 "Frame" artboards (K1E-0, K1H-0) sit at 0,0 on page p-M-0, on top of Orb concept 01. Origin unknown; not deleted.
- DONE: concept 07 "Blurred cover" added on p-N-0 (real cover, 24px blur, saturate 1.15, samples at 12/24/40). The stray frames on p-M-0 were worker leftovers and have been deleted. Waiting on Dat to pick an art concept.
- **APPROVED 2026-11-23** (album art kept). Ship dispatched as `ctx_df1b56b…`, a follow-up of ctx_644d1f48d238: rebase, push, open the PR, then check playback on the Vercel preview. Opus merges after the preview passes, then cleans up (release workers, remove worktree music-card-vinyl).
- **SHIPPED 2026-11-23:** PR #109 merged into main as f3b3f63. Workers released, dev server stopped, worktree music-card-vinyl removed. The branch is still on the remote. JOB DONE.
