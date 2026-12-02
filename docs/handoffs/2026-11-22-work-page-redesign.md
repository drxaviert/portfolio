# Handoff: /work page redesign (2026-11-21/22)

## Goal
Dat dislikes the current /work index. This reverses the PR #83 "keep current" decision, deliberately. The session explored new index layouts and the homepage→/work transition.

## Paper (file "portfolio")
- **work-exploration:** 20 Mobbin references. The Mobbin image URLs expire in about 30 days.
- **work-iterations**, left to right:
  - Current · A Composed bands · B Stage + rail · C Index-first · A Night
  - D (credits index + sticky preview, after joycenho.com/work): rest · hover · Night · mobile
  - E (current list + thumbnail): E1 always-on · E2 hover-left · E1 Night · E1 mobile
- **work-transitions:** A/B/C storyboards. Dat found them "kinda complex", which led to the rule: today's open plus at most one shared element, about 1.1s.
- 9 fake projects: Tidal, Lumen, Soft Focus, Driftfield, Paper planes, Night clock, Halftone, Orrery, Static.

## Direction: E2 chosen
E2 is today's list plus a hover thumbnail on the left. Dat liked it and asked for 2x size and scroll testing.

## Prototype
- Worktree `C:/Users/Dat/orca/workspaces/portfolio/proto-work-a`, branch `proto/work-a-transitions` @ adb00a6, pushed. No PR.
- Dev server :3011. Variants via the `?wv=` param and a dev pill:
  - `current`
  - `a-full` / `a-grow` / `a-plain`: A layout plus transitions
  - `e2-v1`: 120×90 thumbnail in the margin, 1120px column. It only uses the margin above about 1377px.
  - `e2`: 240×180 thumbnail in a permanent left rail, list about 865px. Falls back to 160×120 at 768–1199px and 120×90 below 768.
  - `e2-v3` @ 677fba7: v1's text layout with a 240×180 thumbnail in the margin, top-aligned to the row. It only appears in windows wider than about 1615px; below that it falls back to v1. Dat's screenshot was about 1470px wide, so the large thumbnail won't show at that width.
  - `e2-v4` @ ac0b629: v1 text, a fluid thumbnail (about 145px at 1440, 160px at 1470, 240px from 1640), radius var(--radius-lg) 12px, non-hovered rows dimmed to 40% (80ms grace so moving between rows doesn't flash).
  - `e2-v5` @ 1376068: v4, but the 240×180 thumbnail is centred on the cursor and tracks it 1:1. It's clipped at the panel edge, and the nav paints over it.
  - **`e2-v6` @ 0a63642** (dispatch ctx_78587cdbe2c9):
    - v5, with the list aligned to the nav bar's outer edges.
    - `--wd-frame-pad` was promoted from nav-dock.css to :root.
    - Width uses min(1136px, 100vw - 2*framePad), matching the nav bar; the hover fill bleeds 16px past the edges.
  - **DONE at ab898b0** (dispatch ctx_d9131f76128c):
    - The role column is 200px, now RIGHT-aligned (af2a595, Dat's correction; dispatch ctx_ede750055952).
    - Dividers use outline-variant: 0.08 alpha in both Day and Night.
    - The dim moved to the row child, so the lines stay at full opacity.
    - v2 is unchanged.
  - Previously requested:
    - Left-align the role column and widen it to about 200px.
    - Add a 1px outline-variant divider between rows, hidden next to the hovered row.
    - Applies to e2-v1, v3, v4 and v5.
  - **DONE at 2a3494f.**
    - Dim bug root cause: the entrance animation's fill-mode was `both`, which held opacity at 1 over the dim. Changing it to `backwards` fixed v4 and v5.
    - The thumbnail is portalled to body at z 70, above the z-60 nav.
    - Awaiting Dat's v4 vs v5 pick.
  - (old note) Dispatch ctx_29b6d271cf7f: v5 changes to a 480×360 thumbnail painted above the nav (z-60) and loses the panel clip. It also fixes a bug where some non-hovered rows don't dim (root cause pending; possibly the entrance animation's fill-mode). That fix may touch v4 too. Next session: review its worker_done report, then send Dat the links.
  - Dat chose the v4 options via AskUserQuestion: fluid, 40% dim, a new version.
- `?fake=1` adds 9 rows; `?fake=2` adds 30 rows for scroll testing.
- Scroll behaviour:
  - It tracks the row under the pointer (rAF + elementFromPoint).
  - It's clamped between the nav and the panel bottom.
  - Fast scrolls get a 120ms glide, with the image swap held until the scroll settles.
  - The entrance only runs on visible rows, capped at 12.
- Compare: http://localhost:3011/?wv=e2-v1&fake=2 vs ?wv=e2&fake=2. LAN: 192.168.2.33:3011. The pill switches v1/v2 live on /work.
- Orca worker: opencode/DeepSeek, latest dispatch ctx_a6db6f25abba (kept open; the follow-up chain started at ctx_118929d701ac).
- All checks pass: typecheck, lint, 599 tests, build.

## DECISION (2026-11-22): Dat picked e2-v5
- The cursor-hide is DONE at 44867a0 (dispatch ctx_770dee47676a). cursor: none is set on the rows during pointer hover (data-e2-pointer). The thumbnail fade starts at 0.6, so there's no frame where both the cursor and the thumbnail are gone.
- **SHIPPED: PR #96 merged to main @ 37be058** (CI and Vercel passed). The worker is released. Remaining: the proto-work-a worktree. The guard blocked its removal, so Dat has to run `orca worktree rm` manually. The proto/work-a-transitions branch is kept on origin. The previous plan, kept for reference:
  - The worker is building branch feat/work-list-hover-thumb from origin/main, with production v5 only and motion.md/components.md docs.
  - It opens the PR and does NOT merge.
  - Next session: review the PR diff, merge (auto-merge rule), then clean up the proto worktree and worker.
- Production build of v5: e2-v5 becomes the real /work. Remove the wv switcher, the fake rows and the other variants.

## PR #97 MERGED @ b47d149
- A shared BackLink: "← Home" on the index and "← Work" in the reader, at identical rects. The reader's old rail and thumb back links were replaced; the Top controls are kept.
- The worker is released. The work-home-exit worktree still needs removing; Dat runs `orca worktree rm` because the guard blocks it.

## Hover menu on the reader's "← Work" (NEXT)
- Paper page "back-menu" holds the context frame plus V1 Dropdown, V2 Inline expand, V3 Breadcrumb and V4 Side popover, each in Day and Night.
- PR #98 was merged WITHOUT Dat's approval (my mistake). Dat chose to keep it on main and make changes in a follow-up PR.
  - In flight: worktree crumb-tweak, branch fix/breadcrumb-current-separator, dispatch ctx_142e170801ce, port 3014.
  - The change: the current crumb uses the nav's selected weight with no fill, and the separators move to --on-surface-variant, at ≥3:1 contrast.
  - Dat approved it. **PR #99 MERGED @ 6fa4ca2.** Separators use on-surface-variant at weight 400 (8.6:1 contrast). The current item stays at 500, matching the nav. The worker is released.
  - **PR #100 MERGED @ 89e0c4c**, approved by Dat. The current crumb stays at weight 500 and is underlined (1px, currentColor, 4px offset, skip-ink auto). A bold version (600) was tried and rejected. The worker is released.
  - Worktrees for Dat to remove: crumb-600, crumb-tweak, proto-back-menu, work-home-exit, proto-work-a.
- **PR #98 MERGED @ fec38b6:**
  - A Breadcrumb that reuses NAV_ITEM_CLASS and the GlideCapsule, which was extracted from the nav: 16px/500, 32px tall, 8px radius.
  - The index shows "Home / Work"; the reader shows "Home / Work / Title".
  - The worker is released. Dat still needs to remove the worktrees proto-back-menu, work-home-exit and proto-work-a.
- Dat picked CRUMB for both pages: the index shows "Home / Work", the reader "Home / Work / Title". It must match the nav item and Glide spec.
  - In flight on branch feat/back-breadcrumb, a follow-up to ctx_828d518f7625. The worker opens the PR and does NOT merge.
  - Next: review, merge (approved), release the worker, and Dat removes the proto-back-menu worktree.
- The pill bug is fixed at 0216661: the variant now lives in a module store, and the URL had been overriding the click.
- Dat's call: each design must be VISIBLE AT REST (real UX), not hover-only:
  - inline and crumb always show;
  - dropdown and side become split buttons with a chevron.
  - DONE at 9a58d90 (dispatch ctx_828d518f7625). Inline rests with Work as the solid selected segment. Every variant uses a 32px row, and the article top sits at 184 in all of them. Then Dat picks one, it becomes a PR, and the proto-back-menu worktree gets cleaned up.
- Earlier: the prototype was built at proto/back-menu @ 9df1ef6, all checks pass. Esc layering: the menu's keydown calls preventDefault, and the drawer's useEscToClose already skips events with defaultPrevented set. Awaiting Dat's pick. Details: worktree proto-back-menu, branch proto/back-menu, dispatch ctx_9c6b3e24d0fb, port 3013. The switch is `?bm=dropdown|inline|crumb|side`.
- Then build it into the BackLink seam that PR #97 left in place.

## (old) Follow-up: back-to-home controls (PR #97)
- Worktree `work-home-exit`, branch feat/work-home-exit @ 6dd0268, dev server :3012. Dispatch ctx_d57030eb4c42.
- The orb has a Home tooltip and hover (it already linked home).
- Dat disliked the placement of the × that sits below the nav. The `?xv=` variants to compare are below | nav | corner | back | pill.
- The nav variant shifts the nav contents 93px left even on /.
- The corner variant straddles the panel corner, because the gutter is only 16px.
- Next: Dat picks a variant, then strip the xv switch, merge, and clean up.

## Next steps
1. Dat picks v1 or v2, plus any tweaks.
2. Clean up for production. Remove the `wv` switcher, the fake rows and the A variants; make E2 the real /work list.
3. Open the PR, merge (auto-merge rule), log the motion in docs/design-system/motion.md, then clean up the worktree.

## Gotchas
- The homepage featured card on main is empty since 41f388b.
- Technique labels are a slug map; the frontmatter has no tags field.
- Paper ignores transform scale.
- Mobbin and Paper are Claude-only, so DeepSeek can't reach them.
- On 2026-11-22, `tope` was moved to main @ 36ae299 by another session. The earlier untracked handoffs here vanished, and this file was recreated.
