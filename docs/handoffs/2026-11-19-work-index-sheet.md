# /work drawer: fix + verify loop (handoff, 2026-11-19, updated)

## Goal
`/work` is the same drawer as the project reader, holding the grid or list. It grows from the nav "Work" capsule or morphs from a homepage card. Clicking a project cross-fades the index into the study, and "← Work" fades back.

## Decisions + why (Dat)
- The 92dvh sheet was rejected; it's the same drawer as the reader. One shared `app/work/layout.tsx`, no `@modal` slot (that version drew two panels on a direct load).
- Dat chose to fix audit items 1–7. Deferred: Esc spam under close=B, the 25px toggles, `og:url` and the sitemap, `useProtoKeys` registered twice, stale comments.
- After 3 races in the drawer's open/close logic, Opus ordered a rebuild around one state owner instead of more guards.
- Still open, Dat to pick: `?close=a|b` (keys A/B) and `?layout=grid|list` (keys G/L). Dat has the links (3013 and LAN, below).

## Current state
- Worktree `C:/Users/Dat/orca/workspaces/portfolio/work-index`, branch `feat/work-index`, not pushed. Dev server on 3013, test links `http://localhost:3013/work?close=a&layout=grid` and `http://192.168.2.33:3013/...`.
- Commits on top of 4fcf10e:
  - `1ef71f0`: fixes 1–7.
  - `ed86bf7`: the cross-fade copy keeps scroll.
  - `a47f66d`: the copy no longer replays the entrance.
  - `85240bf`: the cached tree re-arms on reopen (Dat's bug: the 2nd Work click showed nothing).
  - `da024e1`: closing is interruptible, and the Back→reopen morph plays.
  - `1c94f8b`: lifecycle state machine (closed/opening/open/closing + generation; lock and inert derived from phase; `use-overlay-behaviour.ts` gets a `lockScroll` option). Seeded 200-sequence storm test; 531 tests, build passes.
- **In flight:** the auditor's re-verify of `1c94f8b` = dispatch `ctx_c3d74e94a59d` (brief: scratchpad `verify14.md`).
  - Storms at 0–160ms gaps, reopen timings and Back.
  - No Navigation API (Firefox/WebKit, or `navigation` forced undefined).
  - Other overlays that use `use-overlay-behaviour`.
  - Full regression list.
- Workers: builder terminal `structworker_eda4ef05` (latest dispatch `ctx_4624df3d53a4`); auditor terminal `structworker_61029677` (latest `ctx_c3d74e94a59d`). Run `run_90f0a459a8ff`. Follow up with `orca orchestration send --to dispatch:<latest ctx>`.

## Gotchas
- The PreToolUse destructive guard blocked an inline `send --body` that had a long brief. Write the brief to the scratchpad and pass `--body "$(cat file)"`.
- The PlayCard is empty by design on this branch (generative art paused); it isn't a bug.
- At 375 the drawer is full-bleed, so there's no backdrop and Esc is the only tap-outside close.
- Briefs must require `git commit -F <file>`. `--worktree path:...` for worker-start. The main checkout is still on `proto/type-scale`.

## Verify result for 1c94f8b
- The auditor passed everything with the Navigation API present: storms, reopen, overlays and regressions, in Chromium, Firefox and WebKit at both widths.
- Only the fallback with no Navigation API still fails. A storm strands the drawer in `closing` with the page locked, in 2 of 10 runs (`use-morph.ts:794-837`, `:802`, `:848`).
- That's sent to the builder as dispatch `ctx_5a53ae1c0edf` (brief: scratchpad `fix15.md`), as a follow-up of `ctx_4624df3d53a4`.

- The builder fixed it in `26eaa63`, by adding a no-API click re-entry and a 1.5s re-open if the exit never lands. Tests pass, 533 in total.
- The auditor's re-verify is in flight as a follow-up of `ctx_c3d74e94a59d`. It includes a throttled-network check that a slow close doesn't spring back open.

## Next steps
1. (Superseded: the builder is done, at `26eaa63`.) Read the builder's report on the fix15 brief (`orca orchestration inbox --terminal run:run_90f0a459a8ff --limit 3 --full`). Then have the auditor re-run the stripped-API storm and the API storm (follow-up of `ctx_c3d74e94a59d`). If it passes, tell Dat it's verified.
2. Dat picks A/B and grid/list. Then remove the toggles (`/work` can go back to static), log the motion to `docs/design-system/motion.md`, PR, merge, push (auto-merge after approval).
3. Still waiting on Dat: merging `docs/design-system-values` (3ef18f0), and the agent-permission scope.
4. After the merge: release both workers and remove the work-index worktree.

## Update: re-verify of 26eaa63 (2026-11-19)
- Passed: the storms (95 runs, with and without the Navigation API, 0 stuck), the reopen timings, the Back morph, and the cross-fade.
- Failed (High): on a slow network a close springs back open. EXIT_FALLBACK_MS 1500 (`use-morph.ts:124`) and the fallback at `:968-980` reopen the drawer before a slow exit lands.
- Sent to the builder as fix16 (scratchpad `fix16.md`), dispatch `ctx_9a8fbabe34f5`. Rule: nothing reopens without a real re-entry signal, and a timer alone never reopens it.
- Next: once the builder reports, the auditor re-runs the throttled close and the stripped-API storm (follow-up of `ctx_7d362c47d16b`).
- `63d26bd` (fix16) has been verified. The auditor passed all 5 checks: a throttled close never reopens, a cancelled exit stays closed, 30 storms with 0 bad, reopen/Back/cross-fade, and a11y while closed. The drawer itself is done.
- The workers are idle (builder `ctx_9a8fbabe34f5`, auditor `ctx_6cc5f054ce6c`). The only thing left is Dat's A/B and grid/list pick, then Next steps item 2.
- Dat picked close B, plus a real grid/list toggle for visitors (it reuses the theme-toggle style, defaults to grid and is remembered) in place of a single layout. This went to the builder as fix17 (scratchpad `fix17.md`), which also fixes the Esc spam under B.
- fix17/18 are done and audited: close B plus the Esc guard (18a7f59), the grid/list toggle (5361136), and the scroll round trip plus the moved head script (cb6785a); 536 tests. Waiting on Dat's feel approval of the toggle. Then log the motion to motion.md, open the PR, merge, push, and clean up the workers and worktree.
- Dat approved the prototype on 2026-11-19. ship19 (motion.md, PR, merge) went to the builder as a follow-up of ctx_0fdf86a1c8e2.
- SHIPPED: PR #74 merged as b88e70d on origin/main, and both workers have been released. Remaining: remove the worktree C:/Users/Dat/orca/workspaces/portfolio/work-index once Dat OKs it, and check whether the port 3013 dev server is still running. There's a flaky drawer-shell.test.tsx under parallel load (it failed once, then passed on re-run).
- CLOSED 2026-11-19: the worktree has been removed, the dev server on 3013 is stopped and the workers are released. Job done.
