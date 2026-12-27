# Portfolio repo rules

Next.js portfolio; design work runs in Orca worktrees.

## Task tracking (beads)

- `bd` is the source of truth for open work. Start with `bd ready`; use the
  issue ID (`pf-...`) in commits, PRs, and reports.
- Claim with `bd update <id> --claim`; record findings with
  `bd update <id> --append-notes "..."`; close with
  `bd close <id> --reason "..."`.
- Do not create new `docs/handoffs/*.md` files. If work has no issue, create
  one under the matching epic (`bd create "Title" -t task -p 2 --parent pf-...`).
  Existing handoffs are historical source material only.
- Before `/clear` or a fresh session, update the active issue (notes + status)
  and give Dat its ID. `bd show <id>` is the handoff.
- Full command reference: `docs/beads.md`. Verify the shared workspace with
  `bd where`.

## Design and MCP sessions

- Opus orchestrates. Delegate Figma, Mobbin, Paper, and browser/design work to an Opus 5.6 subagent or Orca worker on medium effort (`--model claude-opus-5-6 --effort medium`). Opus makes the final judgment.
- One design pass per session where practical.
- Images stay out of the main chat: no screenshots, Figma/Paper exports, browser captures, or Read on image files. A short, single-purpose Sonnet subagent or worker looks and reports back in words only (what it saw, issues, `file:line` or node refs, saved path), never the image. Budget: at most 10 images or node exports per job; prefer node data and text scans. Put this rule in every worker brief that involves browser, Figma, Paper, or Mobbin work.
- Task state lives in beads (see `docs/beads.md`).
- If Dat pastes a screenshot into a long chat: describe it in 1-2 lines and suggest a fresh chat for more image work.

## Worktree hygiene

- Keep the orchestrator chat separate from implementation chats.
- Check for `package.json` before running `pnpm`; a design branch may not include one.

## Worktree cleanup

- `node scripts/worktree-clean.mjs --dry-run`, then `node scripts/worktree-clean.mjs` (add `--stale` to also quarantine unregistered `.claude/worktrees/agent-*` folders and leftover folders under the Orca workspaces root that have no `.git`).
- Detached-HEAD worktrees get the same checks as branch worktrees (pf-h2p.33): removed when HEAD is already in `origin/main` and tracked files are clean (untracked files quarantined first); kept as "unmerged" if HEAD has commits not in `origin/main`, and as dirty if tracked files changed. There is no branch to look up or delete, so the squash-PR test does not apply.
- It removes only worktrees whose HEAD is already in `origin/main` (ancestor or patch-equivalent) or is a squash-merged PR tip, and whose tracked files are clean; it quarantines untracked files under `C:/Users/Dat/orca/quarantine/` and deletes merged branches. Squash test: `gh pr list --state merged --head <branch>` returns a PR whose `headRefOid` equals the local tip (so nothing was committed after the merge); the log says "squash-merged via #N". Open, closed-unmerged, no PR, extra commits, or `gh` unavailable (one warning, git history only) keep the branch. It never force-removes a worktree and never touches the current worktree.
- Windows long paths and busy folders are handled by the script (pf-h2p.19): it first unlinks any symlink or junction inside a finished worktree (link only, never the target; untracked paths behind a link are never moved), then runs `git -c core.longpaths=true worktree remove` (never `--force`). If git still leaves the folder ("Filename too long", "Directory not empty"), the folder is moved to `C:/Users/Dat/orca/quarantine/portfolio-<date>/removed-worktrees/<name>` and `git worktree prune` runs; `--dry-run` prints that fallback. If the move fails because a process holds the folder, the script names the path and any process whose command line mentions it and leaves the folder (it never kills anything; close the holder and re-run, and the half-removed leftover is then quarantined as stale). Do not move or delete such folders by hand.
- Do not hand-roll `rm -rf`, `Remove-Item`, or `git branch -D` for this; those prompt by design. The script is the approved path.

## Specs

- After a feature ships, add/update `specs/<feature>.md` (route, what's on it, actions, states; ≤30 lines).

## Daily painting text

- Every painting the card shows needs a description. When `pnpm art:missing` lists any (the
  written text runs out, or the Met's pool changes), or you notice one without text, write it
  yourself, following "Writing a description" in `specs/daily-painting.md`: voice, allowed
  sources (never fetch metmuseum.org pages), where to store it, priority order.
- Writing happens in agent sessions only: no runtime AI and no scheduled job.

## Media and browser tests

- Never run browser, playback or performance sessions against production media. Set
  `MEDIA_ORIGIN=local`, populate `media/local/` with `pnpm post --local`, and load the app from the
  dev server. Blob is paused and R2 transfer costs money; tests must not touch either.
- R2 credentials live in `.env.r2` (gitignored). Never print or commit a value; the loader names a
  missing key without echoing it.
- See `docs/design-system/media.md` for the R2 migration and local-media route.
