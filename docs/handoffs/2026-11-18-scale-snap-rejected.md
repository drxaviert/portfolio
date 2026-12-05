# Scale snap rejected (handoff, 2026-11-18)

## Outcome
The scale audit from 2026-11-18-scale-audit.md was applied on branch feat/scale-snap and then rejected. Dat said even the static snaps "felt weird", so everything was reverted. Nothing was merged. main = origin/main = 8d51208.

## What happened
- a9127af snapped about 450 values and 8b94232 added the docs/design-system pages. Together they brought the drawer/carousel glitches back.
- Root cause: --ease-* tokens were redefined from keywords to beziers, which affected every consumer site-wide. The carousel --u went 36→40, but 36 is 3× the 12px gap. The edge mask went 28→32 (undoing PR #59). The frame pad went 60→64, and the nav top derives from it.
- fb1d338/2c31af2 restored the motion and the nav. f2f17d4 restored motion byte-for-byte while keeping the static snaps. It still felt off, so the whole branch was dropped.

## Decisions
- Don't re-propose a bulk snap of code values (memory: scale-snap-rejected).
- If design-system docs are wanted: document the current values as-is, with no code changes.

## Cleanup state
- The worker is released and the 3011 server is stopped.
- Git no longer lists either worktree, and the feat/scale-snap branch is gone.
- Leftover folders on disk (Dat to delete, since the guard blocks me):
  - C:/Users/Dat/AppData/Local/Temp/opencode/scale-snap-main
  - C:/Users/Dat/orca/workspaces/portfolio/scale-snap (also remove it from the Orca sidebar)
- The old audit artifacts are in the previous session's scratchpad. The review page https://claude.ai/artifact/XpcbB9ErE6DMa4QUdGDY6n is now stale.

## Next
Nothing is pending for this job. Start a fresh session for new work.
