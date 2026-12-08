#!/usr/bin/env node
/**
 * Remove finished worktrees, merged branches and stale agent folders.
 *
 * "Finished" is strict and checked at run time. A branch counts as merged by
 * either test:
 *   1. Git history: every commit is already in origin/main, as an ancestor or
 *      as a patch-equivalent commit (`git cherry`).
 *   2. Squash merge: GitHub reports a merged PR for the branch
 *      (`gh pr list --state merged --head <branch>`) and the local branch tip
 *      equals that PR's headRefOid. A squash merge rewrites the commits, so
 *      test 1 cannot see it; the matching tip proves nothing was committed
 *      after the merge. Branches that pass are deleted with -D, logged as
 *      "squash-merged via #N". An open, closed-unmerged or missing PR, extra
 *      local commits, or a different tip all keep the branch.
 *   If `gh` is missing, unauthenticated or offline, one warning is printed and
 *   only test 1 applies. An unknown answer is never treated as merged.
 * On top of that, no tracked files may be modified (untracked files are
 * quarantined first).
 *
 * Stale folders (checkout-like directories that git no longer tracks as
 * worktrees) are quarantined, never deleted, and only when every source file
 * in them already exists in the repository's object database.
 *
 * It never force-removes a worktree and never touches the current worktree or
 * the main checkout. Anything that fails a check is reported and left alone.
 *
 * Test hook: WORKTREE_CLEAN_GH_FIXTURE=<file.json> replaces gh with a map of
 * branch -> [{number, headRefOid}] (or {"__error": true} to simulate no gh).
 *
 * Usage:
 *   node scripts/worktree-clean.mjs             # clean
 *   node scripts/worktree-clean.mjs --dry-run   # report only
 *   node scripts/worktree-clean.mjs --fetch     # git fetch origin first
 *   node scripts/worktree-clean.mjs --no-stale  # skip stale folder quarantine
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const includeStale = !args.has('--no-stale');
const doFetch = args.has('--fetch');

const run = (cmd, argv, opts = {}) =>
  execFileSync(cmd, argv, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

const runQuiet = (cmd, argv, opts = {}) => {
  try {
    return run(cmd, argv, opts);
  } catch {
    return null;
  }
};

const git = (root, ...argv) => run('git', ['-C', root, ...argv]);
const gitQuiet = (root, ...argv) => runQuiet('git', ['-C', root, ...argv]);
const oneLine = (text) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ');
const toPosix = (p) => p.replace(/\\/g, '/');
const norm = (p) => toPosix(path.resolve(p)).toLowerCase().replace(/\/+$/, '');

function main() {
  const cwd = process.cwd();
  const currentRoot = toPosix(run('git', ['-C', cwd, 'rev-parse', '--show-toplevel']).trim());
  const worktrees = parseWorktrees(cwd);
  // `git worktree list` prints the main checkout first; it is the anchor for
  // shared state such as .claude/worktrees.
  const mainRoot = worktrees[0]?.path || currentRoot;

  if (doFetch && !dryRun) run('git', ['-C', mainRoot, 'fetch', 'origin', '--quiet']);
  if (!gitQuiet(mainRoot, 'rev-parse', '--verify', 'origin/main')) {
    fail('origin/main not found. Run `git fetch origin` first.');
  }
  const originMain = git(mainRoot, 'rev-parse', 'origin/main').trim();

  const quarantine = path.join(
    process.env.ORCA_QUARANTINE_ROOT || path.join(process.env.USERPROFILE || process.env.HOME || mainRoot, 'orca', 'quarantine'),
    `portfolio-${new Date().toISOString().slice(0, 10)}`,
  );

  const removed = [];
  const unregistered = [];
  const skipped = [];
  const quarantined = [];

  const quarantineFolder = (dir, kind, name) => {
    let dest = path.join(quarantine, kind, name);
    if (fs.existsSync(dest)) dest = `${dest}-${Date.now()}`;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.renameSync(dir, dest);
    quarantined.push(dir);
    console.log(`  quarantined stale ${dir}`);
  };

  console.log(`repo: ${mainRoot}`);
  console.log(`quarantine: ${quarantine}`);
  console.log(dryRun ? 'mode: dry run' : 'mode: clean');

  const registered = new Set(worktrees.map((w) => norm(w.path)));

  for (const wt of worktrees) {
    if (!fs.existsSync(wt.path)) continue;

    const branch = wt.branch ? wt.branch.replace('refs/heads/', '') : '(detached)';
    // Exclusions run before the merge check so a clean main checkout can never
    // be mistaken for finished feature work. `git worktree list` prints the
    // main checkout first; its branch may be something other than main, so the
    // path check is separate from the branch check.
    const protectedReason =
      norm(wt.path) === norm(mainRoot)
        ? 'main checkout'
        : norm(wt.path) === norm(currentRoot)
          ? 'current worktree'
          : branch === 'main'
            ? 'main branch'
            : !wt.branch
              ? 'detached HEAD'
              : wt.head === originMain
                ? 'fresh at origin/main'
                : null;
    if (protectedReason) {
      skipped.push(`${wt.path} [${branch}] ${protectedReason}`);
      continue;
    }
    // A locked worktree belongs to a live session (e.g. a Claude agent). Never
    // unlock it; say why it stays.
    if (wt.locked !== null) {
      skipped.push(`${wt.path} [${branch}] locked${wt.locked ? ` (${wt.locked})` : ''}`);
      continue;
    }
    const mergedBy = mergedReason(mainRoot, wt.head, branch);
    if (!mergedBy) {
      skipped.push(`${wt.path} [${branch}] unmerged`);
      continue;
    }

    const status = (gitQuiet(wt.path, 'status', '--porcelain', '-uall') || '').split('\n').filter(Boolean);
    const modified = status.filter((l) => !l.startsWith('?? '));
    const untracked = status.filter((l) => l.startsWith('?? ')).map((l) => l.slice(3));
    if (modified.length) {
      skipped.push(`${wt.path} [${branch}] ${modified.length} modified file(s)`);
      continue;
    }

    if (untracked.length) {
      if (dryRun) {
        for (const rel of untracked) console.log(`  would quarantine ${wt.path}/${rel}`);
      } else {
        for (const rel of untracked) {
          const src = path.join(wt.path, rel);
          const dest = path.join(quarantine, 'artifacts', path.basename(wt.path), rel);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.renameSync(src, dest);
          quarantined.push(`${wt.path}/${rel}`);
        }
      }
    }

    if (dryRun) {
      console.log(`  would remove ${wt.path} [${branch}] (${mergedBy})`);
      removed.push(wt.path);
      continue;
    }

    let refusal = null;
    try {
      run('git', ['-C', mainRoot, 'worktree', 'remove', wt.path]);
    } catch (err) {
      refusal = String(err.stderr || err.message || 'unknown error').trim();
    }
    // The exit code alone is not enough: git can unregister a worktree and still
    // fail to delete the folder. Re-check registration and the folder.
    const stillRegistered = parseWorktrees(mainRoot).some((w) => norm(w.path) === norm(wt.path));
    const folderLeft = fs.existsSync(wt.path);
    if (!stillRegistered && !folderLeft) {
      removed.push(wt.path);
      console.log(`  removed ${wt.path} [${branch}] (${mergedBy})`);
    } else if (!stillRegistered) {
      unregistered.push(wt.path);
      console.log(`  unregistered ${wt.path} [${branch}] but the folder is still on disk; run with --stale to quarantine it`);
      if (refusal) console.log(`    git: ${oneLine(refusal)}`);
    } else {
      skipped.push(`${wt.path} [${branch}] refused: ${oneLine(refusal || 'still registered')}`);
    }
  }

  if (!dryRun) runQuiet('git', ['-C', mainRoot, 'worktree', 'prune']);

  const staleRoot = path.join(mainRoot, '.claude', 'worktrees');
  if (includeStale && fs.existsSync(staleRoot)) {
    for (const entry of fs.readdirSync(staleRoot, { withFileTypes: true })) {
      if (!entry.isDirectory() || !/^agent-[0-9a-f]+$/.test(entry.name)) continue;
      const dir = toPosix(path.join(staleRoot, entry.name));
      if (registered.has(norm(dir))) continue;
      if (fs.existsSync(path.join(dir, '.git'))) continue; // still a real worktree
      if (!isRecoverable(mainRoot, dir)) {
        skipped.push(`${dir} stale folder holds content not in git`);
        continue;
      }
      if (dryRun) {
        console.log(`  would quarantine stale ${dir}`);
        continue;
      }
      quarantineFolder(dir, 'stale-claude-worktrees', entry.name);
    }
  }

  // Orca keeps worktrees in <...>/workspaces/<repo>/<name>. A folder there that
  // is neither registered nor a checkout (no .git) is a leftover, not a workspace.
  if (includeStale) {
    const workspaceRoots = new Set();
    for (const wt of worktrees) {
      if (!/\/workspaces\//i.test(wt.path)) continue;
      workspaceRoots.add(toPosix(path.dirname(wt.path)));
    }
    for (const root of workspaceRoots) {
      if (!fs.existsSync(root)) continue;
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/^[a-z0-9._-]+$/i.test(entry.name)) continue;
        const dir = toPosix(path.join(root, entry.name));
        if (registered.has(norm(dir)) || norm(dir) === norm(currentRoot)) continue;
        if (fs.existsSync(path.join(dir, '.git'))) continue;
        if (!fs.existsSync(path.join(dir, 'package.json'))) continue; // not a checkout
        if (!isRecoverable(mainRoot, dir)) {
          skipped.push(`${dir} stale folder holds content not in git`);
          continue;
        }
        if (dryRun) {
          console.log(`  would quarantine stale ${dir}`);
          continue;
        }
        quarantineFolder(dir, 'stale-workspaces', entry.name);
      }
    }
  }

  const branches = (gitQuiet(mainRoot, 'for-each-ref', '--format=%(refname:short)', 'refs/heads') || '')
    .split('\n')
    .filter(Boolean);
  // Only worktrees that still hold a .git count as checked out. Orca leaves
  // plain copies behind after it drops a worktree registration, and the branch
  // loop below must not mistake those folders for a live checkout.
  const checkedOut = new Set(
    worktrees.filter((w) => fs.existsSync(path.join(w.path, '.git'))).map((w) => w.branch).filter(Boolean),
  );

  let branchesDeleted = 0;
  for (const branch of branches) {
    if (branch === 'main' || checkedOut.has(`refs/heads/${branch}`)) continue;
    const tip = (gitQuiet(mainRoot, 'rev-parse', `refs/heads/${branch}`) || '').trim();
    const mergedBy = mergedReason(mainRoot, tip || branch, branch);
    if (!mergedBy) {
      skipped.push(`branch ${branch} not merged`);
      continue;
    }
    if (dryRun) {
      console.log(`  would delete branch ${branch} (${mergedBy})`);
      branchesDeleted++;
      continue;
    }
    const soft = runQuiet('git', ['-C', mainRoot, 'branch', '-d', branch]);
    if (soft !== null) {
      branchesDeleted++;
      console.log(`  deleted branch ${branch} (${mergedBy})`);
      continue;
    }
    // Squash-merged branches are not ancestors of origin/main, so -d refuses.
    // -D is only reached after a merge proof: every patch upstream, or a merged
    // PR whose headRefOid equals the branch tip.
    runQuiet('git', ['-C', mainRoot, 'branch', '-D', branch]);
    branchesDeleted++;
    console.log(`  deleted branch ${branch} (force; ${mergedBy})`);
  }

  console.log('');
  console.log(
    `${dryRun ? 'Would remove' : 'Removed'} ${removed.length} worktree(s), ` +
      (unregistered.length ? `${unregistered.length} unregistered with folder left (run --stale), ` : '') +
      `${branchesDeleted} branch(es), quarantined ${quarantined.length} item(s).`,
  );
  if (skipped.length) {
    console.log('Kept:');
    for (const line of skipped) console.log(`  - ${line}`);
  }
}

function parseWorktrees(mainRoot) {
  const raw = git(mainRoot, 'worktree', 'list', '--porcelain');
  return raw
    .split(/\r?\n\r?\n/)
    .map((block) => block.split(/\r?\n/))
    .filter((lines) => lines[0]?.startsWith('worktree '))
    .map((lines) => ({
      path: toPosix(lines[0].slice('worktree '.length)),
      head: (lines.find((l) => l.startsWith('HEAD ')) || '').slice(5).trim(),
      branch: (lines.find((l) => l.startsWith('branch ')) || '').slice(7).trim(),
      // null when unlocked; otherwise the (possibly empty) lock reason.
      locked: (() => {
        const l = lines.find((x) => x === 'locked' || x.startsWith('locked '));
        return l === undefined ? null : l.slice(6).trim();
      })(),
    }));
}

function isAncestor(root, ref, ancestor) {
  try {
    execFileSync('git', ['-C', root, 'merge-base', '--is-ancestor', ref, ancestor], {
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

/** True when `ref` is an ancestor of, or patch-equivalent to, origin/main. */
function isMerged(root, ref) {
  if (isAncestor(root, ref, 'origin/main')) return true;
  const cherry = gitQuiet(root, 'cherry', 'origin/main', ref);
  if (cherry === null) return false;
  return !cherry.split(/\r?\n/).some((line) => line.startsWith('+'));
}

let ghWarned = false;

/**
 * Merged PRs for `branch` as [{number, headRefOid}], or null when GitHub could
 * not be asked (gh missing, unauthenticated, offline). Warns once.
 */
function mergedPrs(root, branch) {
  const warn = (why) => {
    if (!ghWarned) console.warn(`worktree-clean: gh unavailable (${why}); squash-merge check skipped, using git history only`);
    ghWarned = true;
    return null;
  };
  if (ghWarned) return null;
  let raw;
  const fixture = process.env.WORKTREE_CLEAN_GH_FIXTURE;
  if (fixture) {
    const map = JSON.parse(fs.readFileSync(fixture, 'utf8'));
    if (map.__error) return warn('fixture error');
    raw = JSON.stringify(map[branch] || []);
  } else {
    try {
      raw = run('gh', ['pr', 'list', '--state', 'merged', '--head', branch, '--json', 'number,headRefOid,mergedAt'], {
        cwd: root,
        timeout: 30000,
      });
    } catch (err) {
      return warn(err.code === 'ENOENT' ? 'not installed' : oneLine(String(err.stderr || err.message || 'failed')).slice(0, 80));
    }
  }
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : warn('unexpected output');
  } catch {
    return warn('unparseable output');
  }
}

/**
 * Why `ref` (a commit; `branch` is its branch name, if any) counts as merged,
 * or null when it does not. Squash merges leave the original commits out of
 * main's history, so history alone misses them; the second test asks GitHub for
 * a merged PR whose headRefOid is exactly `ref`, which also proves there are no
 * commits after the merge.
 */
function mergedReason(root, ref, branch) {
  if (isMerged(root, ref)) return 'merged into origin/main';
  if (!branch || branch === '(detached)') return null;
  const prs = mergedPrs(root, branch);
  const hit = prs && prs.find((pr) => pr && pr.headRefOid === ref);
  return hit ? `squash-merged via #${hit.number}` : null;
}

/**
 * True when every source file under `dir` is already stored as a blob in the
 * repo, i.e. quarantining the folder cannot lose content that only exists on
 * disk. Build output and node_modules are ignored; they are reproducible.
 */
function isRecoverable(root, dir) {
  const roots = ['src', 'specs', 'docs', 'scripts', path.join('content', 'work')];
  const files = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) files.push(full);
    }
  };
  for (const rel of roots) {
    const full = path.join(dir, rel);
    if (fs.existsSync(full)) walk(full);
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && !entry.name.endsWith('.tsbuildinfo')) files.push(path.join(dir, entry.name));
  }
  if (!files.length) return true;

  const hashes = (gitInput(root, ['hash-object', '--stdin-paths'], files.join('\n')) || '')
    .split(/\r?\n/)
    .filter(Boolean);
  if (hashes.length !== files.length) return false;
  const checked = gitInput(root, ['cat-file', '--batch-check'], `${hashes.join('\n')}\n`) || '';
  return !checked.split(/\r?\n/).some((line) => line.endsWith(' missing'));
}

/** git with stdin, since `run` deliberately ignores it elsewhere. */
function gitInput(root, argv, input) {
  try {
    return execFileSync('git', ['-C', root, ...argv], {
      encoding: 'utf8',
      input,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch {
    return null;
  }
}

function fail(message) {
  console.error(`worktree-clean: ${message}`);
  process.exit(1);
}

main();
