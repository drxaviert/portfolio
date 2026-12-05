# Handoff: media posting pipeline (2026-11-19)

## Goal
A system for posting images and videos to the portfolio. One media library feeds both the case-study slots and a standalone feed.
Plan (approved): `C:\Users\Dat\AppData\Roaming\orca\claude-profiles\0c58ed56-e13e-40c0-a078-2e32b2ff6005\home\plans\draft-me-a-plan-gentle-shell.md`

## Decisions (Dat)
- **Workflow:** drop files in `media/inbox/`, then run `pnpm post`. No admin page, no auth, no DB.
- **Hosting:** encode locally with ffmpeg and host on Vercel Blob. Mux was rejected.
- **Phases:**
  - 0: research (done)
  - 1: ingest script
  - 2: `<Media>` component in the Figure/Hero/StepFigure/ContactSheet/Cover slots
  - 3: minimal feed built from `content/posts/*.mdx`, kept outside `/work` (feat/work-index is still unmerged)
  - 4: docs

## Phase 0 findings (Hobby plan)
- **Blob limits:** 1 GB storage and 10 GB transfer per month. Going over blocks Blob for about 30 days; Hobby never bills.
- **Video size:** aim for 2–6 MB per loop. The script hard-fails over 10 MB.
- **Image optimisation:** it is capped at 5K transformations a month, after which Vercel returns 402. So images use a custom `next/image` loader over widths generated ahead of time.
- **Range requests:** whether Blob returns 206 is unverified, and Safari needs it. This is the gate before Phase 2. If it fails, videos are served from `/public`.

## Current state
- **Worktree:** `C:/Users/Dat/orca/workspaces/portfolio/media-ingest`, branch `feat/media-ingest` off main. Not pushed.
- **Worker:** DeepSeek (`opencode-go/deepseek-v4.1-flash`).
  - dispatch `ctx_1987f1c7f90c`, task `task_72a38a1f5aa7`, run `run_e27f2d130cc0`
  - Spec: `C:\Users\Dat\AppData\Local\Temp\claude\d69626ef595bb6b7\c5c340f9-8da4-4d1f-9b1f-c67f7fdce4b7\scratchpad\phase1-spec.md`
  - Already built `scripts/post.ts` and committed it. Typecheck, eslint and prettier pass.
  - The dry run works. An 8 s noisy test clip came out at 7.6 MB.
- **Unblocked with reply `msg_d7e8425f6fb7`.** The worker now has to:
  - switch the script to OIDC auth;
  - upload the test files and capture curl evidence for 206 / Accept-Ranges;
  - re-run to show it skips already-uploaded files;
  - delete the test blobs, manifests and archive files.
  - No push and no PR until Opus reviews.

## Auth gotchas
- The new Blob store uses **OIDC**: `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`. There is **no** `BLOB_READ_WRITE_TOKEN`.
- `BLOB_STORE_ID` exists only for Preview and Production, and the integration won't add Development.
- **Fix:** `vercel env pull .env.blob --environment=production --yes`, written to `C:\Users\Dat\orca\portfolio\.env.blob`, which the `.env*` gitignore rule covers. The worker copies it into its worktree.
- The OIDC token lasts about 12 h. Refresh it by re-running the pull.
- The PowerShell execution policy was set to `CurrentUser RemoteSigned` so that `vercel` runs.
- Dat's terminal is sometimes cmd.exe, where `Select-String` doesn't work.

- **Update:**
  - The OIDC wiring is committed (109da41, @vercel/blob 2.9.0).
  - Uploads are still blocked: the token's scope is the Development environment, and the store connection doesn't include Development.
  - The worker's question `msg_10c2abe8ffae` is pending. Dat must add Development to the store's project connection and re-pull `.env.blob`, or create a read-write token.

- **Update 2:**
  - Auth passes now, but the first store was created **private**. A store's access mode can't be changed after creation.
  - Dat has to disconnect the private store and create a **public** one, connected to all environments, then re-pull `.env.blob`.
  - The worker's question `msg_56ac58580779` is pending.

- **Phase 1 DONE:** PR #70 merged into main (d90739a).
  - Public store; the Safari gate passed (206 + Accept-Ranges), so videos stay on Blob.
  - remotePatterns host: `**.public.blob.vercel-storage.com`.
  - Untested: `--audio` and a non-zero `--poster-at`.
  - Cleanup: release the worker `ctx_1987f1c7f90c` and remove the `media-ingest` worktree.
  - Auth: the old private store was disconnected.

## Next steps (Phase 1 is merged, so start at Phase 2)
1. When the worker reports, review the diff in the worktree and the curl evidence.
   - If 206: PR, merge and push. Dat approved the plan; see the auto-merge memory.
   - If no 206: plan to serve video from `/public`.
2. Phase 2, a `<Media>` component, goes to a DeepSeek worker in a new worktree off main. The plan file has the details.
3. Phase 3's feed design is its own session.

## Update 3: Phase 2 dispatched (2026-11-19)
- Phase 1 cleanup: the worker `ctx_1987f1c7f90c` was already released. The `media-ingest` worktree is clean and fully merged, but the guard hook blocks removing it, so Dat has to remove it.
- Phase 2 worker: DeepSeek. Dispatch `ctx_2e256688be3f`, task `task_53f19785047d`, run `run_e27f2d130cc0`.
  - Worktree `C:/Users/Dat/orca/workspaces/portfolio/media-render`, branch `drxaviert/media-render`, off origin/main.
  - Dev port 3014.
  - Spec: `C:\Users\Dat\AppData\Local\Temp\claude\d69626ef595bb6b7\579cd0d9-c341-4dd5-8e7c-6208b2cff2e0\scratchpad\phase2-spec.md`.
  - No push and no PR until Opus reviews.
- Next: review the report, the diff and the browser evidence. Then PR, merge (auto-merge after approval), release the worker and remove the worktree.
- **Worker done:**
  - Commits 8df1f10 and 2b1a83b. Typecheck, lint, 560 tests and the build all pass, and a bad id fails the build.
  - Browser check: AVIF, CLS 0, play/pause tied to visibility, and the reduced-motion button.
  - Demo ids: `pipeline-test-still-4a9b86e544` and `pipeline-test-loop-c0fe9c23ef`.
  - Opus reviewed the diff; it doesn't touch `app/work/**`.
  - It touches `reader.tsx`, `parts.tsx` and the home cards/carousel, which may conflict with feat/work-index at merge.
- The dev server for Dat's review was requested as follow-up `ctx_2abe340a2497`. After that, Dat approves → PR/merge.
- **Dat approved it in the browser (2026-11-19).** The merge was sent as follow-up `ctx_b5e0bd270848`, brief in scratchpad `phase2-merge.md`.
  - The test clips stay in systems-in-motion until real work replaces them.
  - After the merge: release the worker and remove the `media-render` worktree. Dat may need to run the removal because of the guard; also remove `media-ingest`.
  - Next phase: Phase 3 feed design, in its own session.
- **Phase 2 DONE:** PR #71 merged (466f3b3), and the worker is released. Both the `media-render` and `media-ingest` worktrees have been removed. Nothing is in flight.
- Still open:
  - test `--audio` and a non-zero `--poster-at`;
  - Phase 3 feed (its own design session);
  - Phase 4 docs.

## Update 4: Blob token auto-refresh (2026-11-19)
- Dat asked to automate the 12 h OIDC re-pull. `pnpm post` will decode the token's exp and run `vercel env pull` itself when it's missing or within 15 min of expiry; plus a `pnpm blob:env` script.
- DeepSeek worker: dispatch `ctx_5fd71df05a2f`, task `task_e7f4956fe252`, run `run_e27f2d130cc0`.
  - Worktree `C:/Users/Dat/orca/workspaces/portfolio/blob-token-refresh`, branch `feat/blob-token-refresh` off origin/main.
  - Spec: scratchpad `blob-token-refresh-spec.md` (session 4ead4cef). No push or PR until Opus reviews.
- **DONE:** PR #72 merged (98eb246). Worker released. Worktree `blob-token-refresh` removed.

## Update 5: --audio / --poster-at test (2026-11-19)
- DeepSeek worker: dispatch `ctx_07f7c94dbe62`, task `task_ede3293fb57b`. Worktree `C:/Users/Dat/orca/workspaces/portfolio/post-flags-test`, branch `test/post-flags` off origin/main.
- Spec: scratchpad `post-flags-test-spec.md` (session 4ead4cef). Real upload of a test clip, ffprobe + frame comparison, edge cases, then delete test blobs/manifests. No push until Opus reviews.
- **DONE:** both flags work. Fixed `hasAudio` manifest bug (came from source probe, not encode) + poster-at check moved before encode. PR #73 merged (0811f9a). Worker released, worktree removed. Nothing in flight.
- Still open: Phase 3 feed (own design session), Phase 4 docs.

## Update 6: Phase 4 DONE, Phase 3 decided, not started (2026-11-19)
- Phase 4 docs: PR #76 merged (e113328). `docs/workflows/real-work-intake.md` §1 + `docs/design-system/media.md`. Worker released, worktree removed.
- Docs worker findings (not fixed):
  - Work index shows media covers as the neutral surface (`work-grid.tsx:27`, `work-index-list.tsx:31` pass only the scene). Leave until feat/work-index merges.
  - `pnpm post --study <slug>` never uses the slug. Small bug.
  - Images use `<picture>` over pre-generated widths, not a custom next/image loader. This is fine and is documented as built.
- **Phase 3 decisions (Dat):**
  - Route is **`/play`**.
  - The design pass runs as a **separate kept-open Opus lead chat**, started after the plain list merges.
- **Next (fresh session):**
  1. A DeepSeek worker builds the minimal feed in a new worktree off main:
     - `src/lib/posts.ts` globs `content/posts/*.mdx` sorted by date, with no hardcoded order list;
     - `app/play/page.tsx` is a plain static list using `<Media>`;
     - one sample post using the demo ids `pipeline-test-still-4a9b86e544` / `pipeline-test-loop-c0fe9c23ef`;
     - stay outside `/work`;
     - use `pnpm dev:log` and give a LAN URL.
  2. Review it, get Dat's browser OK, then PR/merge.
  3. Start the lead chat for the design pass: grid vs list, nav entry, drawer behaviour. Use `orca worktree create --agent claude --prompt <brief>`.
  4. Optional: fix the `--study` slug bug.

## Update 7: Phase 3a + --study fix dispatched (2026-11-19)
- feat/work-index is now merged (PR #74), so the work-index cover finding in Update 6 can be revisited.
- /play feed: DeepSeek dispatch `ctx_fc1b82848d92`, task `task_34f9f1a55b46`, run `run_e27f2d130cc0`. Worktree `C:/Users/Dat/orca/workspaces/portfolio/play-feed`, branch `drxaviert/play-feed`, dev port 3015. Spec: scratchpad `play-feed-spec.md` (session 054f7355).
- --study slug fix: dispatch `ctx_162dc5e5d232`, task `task_a9d45b7fbfc2`. Worktree `.../post-study-slug`, branch `drxaviert/post-study-slug`. Spec: scratchpad `post-study-slug-spec.md`.
- No push or PR until Opus reviews. After the feed merges: start the /play design lead chat (`orca worktree create --agent claude --prompt <brief>`).
- **--study fix DONE:** PR #77 merged (540633d). Worker released. Worktree `post-study-slug` still on disk (guard blocks removal; Dat to remove).

## Update 8: HLS for long videos dispatched (2026-11-20)
- Dat decided: CMS not needed; keep pipeline. /play feed (branch drxaviert/play-feed, 2e31b70) PARKED, unreviewed. Next after HLS: dev-only media library page (/dev/media, thumbnails + ids + copy tag).
- HLS: auto above 20 s (+ --hls/--no-hls), 3 rungs 1080/720/480, hls.js light lazy-loaded, long videos = controls, no autoplay. Plan: home/plans/sure-can-you-implement-parallel-pebble.md
- DeepSeek dispatch ctx_8125b488b2ea, task task_d59835397af4, run run_749ad5bc953b. Worktree C:/Users/Dat/orca/workspaces/portfolio/media-hls, branch feat/media-hls off origin/main, port 3016. Spec: scratchpad media-hls-spec.md (session 47b102a7). Includes Blob cache-header check. No push until Opus reviews.
- Worker done: 6 commits (4beca06..b66adb5), verified real upload, LEVEL_SWITCHED, cache headers HIT/1y/206, cleanup done. Opus review: b66adb5 ("probably" gate) likely breaks Safari native; follow-up ctx_0a22647d5a7e (task task_ede294f6831b) to use hls.js-first order + keep a demo up on :3016 for Dat (test blobs kept until Opus says clean).
