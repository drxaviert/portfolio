import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const scriptPath = path.resolve("scripts/worktree-clean.mjs");
const posix = (value: string) => value.replace(/\\/g, "/").toLowerCase();

function git(cwd: string, ...args: string[]) {
  return execFileSync(
    "git",
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    {
      cwd,
      encoding: "utf8",
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    },
  );
}

function commitFile(worktree: string, name: string, message: string) {
  fs.writeFileSync(path.join(worktree, name), `${message}\n`);
  git(worktree, "add", name);
  git(worktree, "commit", "-m", message);
}

describe("worktree-clean safety", () => {
  it("never lists the main checkout, the current worktree or fresh worktrees", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "worktree-clean-"));
    const origin = path.join(root, "origin.git");
    const seed = path.join(root, "seed");
    const repo = path.join(root, "repo");
    const merged = path.join(root, "merged");
    const current = path.join(root, "current");
    const fresh = path.join(root, "fresh");
    const detached = path.join(root, "detached");

    try {
      // A local origin with one commit on main, then a clone for the primary
      // checkout. The clone's first `git worktree list` entry is the main
      // checkout; it is clean and sits at origin/main, which is exactly the
      // state that used to be mistaken for finished work.
      git(root, "init", "--bare", "--initial-branch=main", origin);
      git(root, "init", "-b", "main", seed);
      commitFile(seed, "README.md", "seed");
      git(seed, "remote", "add", "origin", origin);
      git(seed, "push", "-u", "origin", "main");
      git(root, "clone", "-b", "main", origin, repo);

      // A merged feature branch, so there is real finished work to remove.
      git(repo, "worktree", "add", "-b", "merged", merged, "origin/main");
      commitFile(merged, "merged.txt", "merged work");
      git(repo, "merge", "--no-ff", "-m", "merge merged", "merged");
      git(repo, "push", "origin", "main");

      // The worktree the script runs from. Its commit is merged too, so only
      // the current-worktree exclusion keeps it out of the removal list.
      git(repo, "worktree", "add", "-b", "current", current, "origin/main");
      commitFile(current, "current.txt", "current work");
      git(repo, "merge", "--no-ff", "-m", "merge current", "current");
      git(repo, "push", "origin", "main");

      // A fresh worktree parked exactly at origin/main with no commits of its
      // own, and a detached worktree at the same commit. Neither is finished
      // work; the detached one stands in for an externally managed session.
      git(repo, "worktree", "add", "-b", "fresh", fresh, "origin/main");
      git(repo, "worktree", "add", "--detach", detached, "origin/main");

      const stdout = execFileSync(process.execPath, [scriptPath, "--dry-run"], {
        cwd: current,
        encoding: "utf8",
      });
      const removals = stdout
        .split(/\r?\n/)
        .map((line) => line.trimStart())
        .filter((line) => line.startsWith("would remove "))
        .map((line) => line.slice("would remove ".length).toLowerCase());

      expect(removals.some((line) => line.startsWith(posix(merged)))).toBe(
        true,
      );
      for (const protectedPath of [repo, current, fresh, detached]) {
        expect(
          removals.some((line) => line.startsWith(posix(protectedPath))),
        ).toBe(false);
      }
      expect(stdout).toMatch(/main checkout/);
      expect(stdout).toMatch(/current worktree/);
      // A detached HEAD exactly at origin/main is fresh, same as a branch.
      expect(stdout).toMatch(/fresh at origin\/main/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("worktree-clean refusal reasons", () => {
  it("keeps a locked worktree, prints the lock reason and never unlocks it", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "worktree-clean-lock-"));
    const origin = path.join(root, "origin.git");
    const seed = path.join(root, "seed");
    const repo = path.join(root, "repo");
    const locked = path.join(root, "locked");

    try {
      git(root, "init", "--bare", "--initial-branch=main", origin);
      git(root, "init", "-b", "main", seed);
      commitFile(seed, "README.md", "seed");
      git(seed, "remote", "add", "origin", origin);
      git(seed, "push", "-u", "origin", "main");
      git(root, "clone", "-b", "main", origin, repo);

      git(repo, "worktree", "add", "-b", "locked", locked, "origin/main");
      commitFile(locked, "locked.txt", "locked work");
      git(repo, "merge", "--no-ff", "-m", "merge locked", "locked");
      git(repo, "push", "origin", "main");
      git(
        repo,
        "worktree",
        "lock",
        "--reason",
        "claude agent (pid 42)",
        locked,
      );

      for (const flags of [["--dry-run"], []]) {
        const stdout = execFileSync(process.execPath, [scriptPath, ...flags], {
          cwd: repo,
          encoding: "utf8",
        });
        expect(stdout).toMatch(/locked \(claude agent \(pid 42\)\)/);
        expect(stdout).not.toMatch(/would remove .*locked/i);
        expect(stdout).not.toMatch(/^\s+removed .*locked/im);
        expect(fs.existsSync(locked)).toBe(true);
        expect(git(repo, "worktree", "list", "--porcelain")).toMatch(
          /^locked /m,
        );
      }
    } finally {
      git(repo, "worktree", "unlock", locked);
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("worktree-clean squash-merge detection", () => {
  const sha = (cwd: string, ref: string) => git(cwd, "rev-parse", ref).trim();

  function setup() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "worktree-clean-sq-"));
    const origin = path.join(root, "origin.git");
    const seed = path.join(root, "seed");
    const repo = path.join(root, "repo");
    git(root, "init", "--bare", "--initial-branch=main", origin);
    git(root, "init", "-b", "main", seed);
    commitFile(seed, "README.md", "seed");
    git(seed, "remote", "add", "origin", origin);
    git(seed, "push", "-u", "origin", "main");
    git(root, "clone", "-b", "main", origin, repo);
    return { root, repo };
  }

  // Two commits on the branch, squashed into one commit on main, so neither
  // ancestry nor `git cherry` can see the merge.
  function squashBranch(repo: string, root: string, name: string) {
    const wt = path.join(root, name);
    git(repo, "worktree", "add", "-b", name, wt, "origin/main");
    commitFile(wt, `${name}-a.txt`, `${name} a`);
    commitFile(wt, `${name}-b.txt`, `${name} b`);
    const tip = sha(wt, "HEAD");
    git(repo, "merge", "--squash", name);
    git(repo, "commit", "-m", `squash ${name}`);
    git(repo, "push", "origin", "main");
    return { wt, tip };
  }

  function runClean(
    repo: string,
    root: string,
    fixture: unknown,
    flags: string[],
  ) {
    const file = path.join(root, "gh.json");
    fs.writeFileSync(file, JSON.stringify(fixture));
    const cwd = path.join(root, "runner");
    if (!fs.existsSync(cwd))
      git(repo, "worktree", "add", "--detach", cwd, "origin/main");
    return execFileSync(process.execPath, [scriptPath, ...flags], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, WORKTREE_CLEAN_GH_FIXTURE: file },
    });
  }

  const branches = (repo: string) =>
    git(repo, "for-each-ref", "--format=%(refname:short)", "refs/heads")
      .split(/\r?\n/)
      .filter(Boolean);

  it("matrix: removes only squash-merged worktrees whose tip equals the PR head", () => {
    const { root, repo } = setup();
    try {
      const good = squashBranch(repo, root, "sq-good");
      const extra = squashBranch(repo, root, "sq-extra");
      commitFile(extra.wt, "after-merge.txt", "after merge");
      const open = squashBranch(repo, root, "sq-open");
      const none = squashBranch(repo, root, "sq-none");
      const dirty = squashBranch(repo, root, "sq-dirty");
      fs.appendFileSync(path.join(dirty.wt, "sq-dirty-a.txt"), "edit\n");
      const stale = squashBranch(repo, root, "sq-stale-tip");

      const fixture = {
        "sq-good": [{ number: 11, headRefOid: good.tip }],
        "sq-extra": [{ number: 12, headRefOid: extra.tip }],
        // open and closed-unmerged PRs are absent from --state merged.
        "sq-open": [],
        "sq-dirty": [{ number: 14, headRefOid: dirty.tip }],
        "sq-stale-tip": [{ number: 15, headRefOid: "0".repeat(40) }],
      };

      const dry = runClean(repo, root, fixture, ["--dry-run"]);
      expect(dry).toMatch(/would remove .*sq-good.*squash-merged via #11/);
      for (const keep of [
        "sq-extra",
        "sq-open",
        "sq-none",
        "sq-dirty",
        "sq-stale-tip",
      ]) {
        expect(dry).not.toMatch(new RegExp(`would remove .*${keep}`));
        expect(dry).not.toMatch(new RegExp(`would delete branch ${keep}`));
      }
      expect(dry).toMatch(/sq-dirty\].*modified file/);
      expect(fs.existsSync(good.wt)).toBe(true);
      expect(branches(repo)).toContain("sq-good");

      const real = runClean(repo, root, fixture, []);
      expect(real).toMatch(/removed .*sq-good.*squash-merged via #11/);
      expect(fs.existsSync(good.wt)).toBe(false);
      expect(branches(repo)).not.toContain("sq-good");
      for (const keep of [extra, open, none, dirty, stale]) {
        expect(fs.existsSync(keep.wt)).toBe(true);
      }
      expect(branches(repo)).toEqual(
        expect.arrayContaining([
          "sq-extra",
          "sq-open",
          "sq-none",
          "sq-dirty",
          "sq-stale-tip",
        ]),
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 120_000);

  it("deletes a squash-merged branch with no worktree, keeps one with extra commits", () => {
    const { root, repo } = setup();
    try {
      const a = squashBranch(repo, root, "sq-orphan");
      const b = squashBranch(repo, root, "sq-orphan-extra");
      commitFile(b.wt, "later.txt", "later");
      git(repo, "worktree", "remove", "--force", a.wt);
      git(repo, "worktree", "remove", "--force", b.wt);
      const fixture = {
        "sq-orphan": [{ number: 21, headRefOid: a.tip }],
        "sq-orphan-extra": [{ number: 22, headRefOid: b.tip }],
      };
      const out = runClean(repo, root, fixture, []);
      expect(out).toMatch(
        /deleted branch sq-orphan \(force; squash-merged via #21\)/,
      );
      expect(branches(repo)).not.toContain("sq-orphan");
      expect(branches(repo)).toContain("sq-orphan-extra");
      expect(out).toMatch(/branch sq-orphan-extra not merged/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 120_000);

  it("falls back to git history when gh is unavailable and warns once", () => {
    const { root, repo } = setup();
    try {
      const sq = squashBranch(repo, root, "sq-nogh");
      const sq2 = squashBranch(repo, root, "sq-nogh2");
      const merged = path.join(root, "anc");
      git(repo, "worktree", "add", "-b", "anc", merged, "origin/main");
      commitFile(merged, "anc.txt", "anc");
      git(repo, "merge", "--no-ff", "-m", "merge anc", "anc");
      git(repo, "push", "origin", "main");
      const out = runClean(repo, root, { __error: true }, ["--dry-run"]);
      // ancestor-merged is still removed; squash-merged stays (unknown, not merged).
      expect(out).toMatch(/would remove .*anc /);
      expect(out).not.toMatch(/would remove .*sq-nogh/);
      expect(fs.existsSync(sq.wt) && fs.existsSync(sq2.wt)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 120_000);

  it("never calls a detached HEAD or the current worktree squash-merged", () => {
    const { root, repo } = setup();
    try {
      const sq = squashBranch(repo, root, "sq-current");
      const detached = path.join(root, "det");
      git(repo, "worktree", "add", "--detach", detached, sq.tip);
      const file = path.join(root, "gh.json");
      fs.writeFileSync(
        file,
        JSON.stringify({ "sq-current": [{ number: 31, headRefOid: sq.tip }] }),
      );
      const out = execFileSync(process.execPath, [scriptPath, "--dry-run"], {
        cwd: sq.wt,
        encoding: "utf8",
        env: { ...process.env, WORKTREE_CLEAN_GH_FIXTURE: file },
      });
      expect(out).toMatch(/current worktree/);
      // detached at the squash tip: the tip is not in origin/main's history and
      // there is no branch to look up a PR for, so it stays as unmerged.
      expect(out).toMatch(/det\b.*\[\(detached\)\] unmerged/);
      expect(out).not.toMatch(/would remove/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 120_000);
});

const isWindows = process.platform === "win32";

/** Make every directory under `dir` writable again so the temp tree can be removed. */
function unlockTree(dir: string) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const child = path.join(dir, entry.name);
      fs.chmodSync(child, 0o700);
      unlockTree(child);
    }
  }
}

describe("worktree-clean long paths, junctions and busy folders", () => {
  function setup() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "worktree-clean-lp-"));
    const origin = path.join(root, "origin.git");
    const seed = path.join(root, "seed");
    const repo = path.join(root, "repo");
    git(root, "init", "--bare", "--initial-branch=main", origin);
    git(root, "init", "-b", "main", seed);
    fs.writeFileSync(path.join(seed, ".gitignore"), "node_modules\n");
    commitFile(seed, "README.md", "seed");
    git(seed, "remote", "add", "origin", origin);
    git(seed, "push", "-u", "origin", "main");
    git(root, "clone", "-b", "main", origin, repo);
    return { root, repo, quarantine: path.join(root, "quarantine") };
  }

  function mergedWorktree(repo: string, root: string, name: string) {
    const wt = path.join(root, name);
    git(repo, "worktree", "add", "-b", name, wt, "origin/main");
    commitFile(wt, `${name}.txt`, name);
    git(repo, "merge", "--no-ff", "-m", `merge ${name}`, name);
    git(repo, "push", "origin", "main");
    return wt;
  }

  const clean = (
    repo: string,
    quarantine: string,
    flags: string[],
    env: Record<string, string> = {},
  ) =>
    execFileSync(process.execPath, [scriptPath, ...flags], {
      cwd: repo,
      encoding: "utf8",
      env: { ...process.env, ORCA_QUARANTINE_ROOT: quarantine, ...env },
    });

  it("moves a too-deep folder to the quarantine when git cannot delete it, and dry run says so", () => {
    const { root, repo, quarantine } = setup();
    let lockedDir: string | null = null;
    try {
      const wt = mergedWorktree(repo, root, "deep");
      let deep = path.join(wt, "node_modules");
      while (deep.length < 330)
        deep = path.join(deep, "nested_dir_with_a_long_name");
      fs.mkdirSync(deep, { recursive: true });
      fs.writeFileSync(path.join(deep, "f.txt"), "x");
      // Windows: the path itself is what git cannot delete (WORKTREE_CLEAN_NO_LONGPATHS
      // turns core.longpaths off). POSIX filesystems have no such limit, so git would
      // delete the deep folder fine; make the same "git cannot delete" condition with a
      // non-writable directory (EACCES: "failed to delete ... Permission denied").
      if (!isWindows) {
        lockedDir = path.dirname(deep);
        fs.chmodSync(lockedDir, 0o500);
      }

      const dry = clean(repo, quarantine, ["--dry-run"]);
      expect(dry).toMatch(/would remove .*deep/);
      expect(dry).toMatch(/fallback .*removed-worktrees/);
      expect(fs.existsSync(wt)).toBe(true);

      const out = clean(repo, quarantine, [], {
        WORKTREE_CLEAN_NO_LONGPATHS: "1",
      });
      expect(out).toMatch(/quarantined worktree/);
      expect(fs.existsSync(wt)).toBe(false);
      expect(git(repo, "worktree", "list")).not.toMatch(/deep/);
      expect(git(repo, "branch")).not.toMatch(/deep/);
    } finally {
      if (lockedDir) unlockTree(root);
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);

  it("unlinks a node_modules junction without touching its target", () => {
    const { root, repo, quarantine } = setup();
    try {
      const wt = mergedWorktree(repo, root, "junc");
      const target = path.join(root, "shared-node-modules");
      fs.mkdirSync(target);
      fs.writeFileSync(path.join(target, "SENTINEL.txt"), "keep");
      fs.symlinkSync(target, path.join(wt, "node_modules"), "junction");

      clean(repo, quarantine, []);
      expect(fs.existsSync(wt)).toBe(false);
      expect(fs.readFileSync(path.join(target, "SENTINEL.txt"), "utf8")).toBe(
        "keep",
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);

  it("keeps unmerged and dirty worktrees", () => {
    const { root, repo, quarantine } = setup();
    try {
      const unmerged = path.join(root, "unmerged");
      git(repo, "worktree", "add", "-b", "unmerged", unmerged, "origin/main");
      commitFile(unmerged, "u.txt", "u");
      const dirty = mergedWorktree(repo, root, "dirty");
      fs.appendFileSync(path.join(dirty, "dirty.txt"), "edit");

      const out = clean(repo, quarantine, []);
      expect(out).toMatch(/unmerged/);
      expect(fs.existsSync(unmerged)).toBe(true);
      expect(fs.existsSync(dirty)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("worktree-clean detached HEAD worktrees (pf-h2p.33)", () => {
  function setup() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "worktree-clean-dt-"));
    const origin = path.join(root, "origin.git");
    const seed = path.join(root, "seed");
    const repo = path.join(root, "repo");
    git(root, "init", "--bare", "--initial-branch=main", origin);
    git(root, "init", "-b", "main", seed);
    commitFile(seed, "README.md", "seed");
    git(seed, "remote", "add", "origin", origin);
    git(seed, "push", "-u", "origin", "main");
    git(root, "clone", "-b", "main", origin, repo);
    return { root, repo, quarantine: path.join(root, "quarantine") };
  }

  // origin/main moves one commit past the detached worktrees' HEAD, so they are
  // behind (an ancestor) rather than fresh at origin/main.
  const advanceMain = (repo: string, name: string) => {
    commitFile(repo, name, name);
    git(repo, "push", "origin", "main");
  };
  const detach = (repo: string, root: string, name: string) => {
    const wt = path.join(root, name);
    git(repo, "worktree", "add", "--detach", wt, "origin/main");
    return wt;
  };
  const run = (cwd: string, quarantine: string, flags: string[]) =>
    execFileSync(process.execPath, [scriptPath, ...flags], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, ORCA_QUARANTINE_ROOT: quarantine },
    });

  it("removes a clean detached worktree already in origin/main; dry run says so", () => {
    const { root, repo, quarantine } = setup();
    try {
      const wt = detach(repo, root, "det-merged");
      advanceMain(repo, "next.txt");
      const dry = run(repo, quarantine, ["--dry-run"]);
      expect(dry).toMatch(/would remove .*det-merged \[\(detached\)\]/);
      expect(fs.existsSync(wt)).toBe(true);
      const out = run(repo, quarantine, []);
      expect(out).toMatch(/removed .*det-merged \[\(detached\)\]/);
      expect(fs.existsSync(wt)).toBe(false);
      expect(git(repo, "worktree", "list", "--porcelain")).not.toMatch(
        /det-merged/,
      );
      expect(git(repo, "for-each-ref", "refs/heads")).not.toMatch(/det-merged/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);

  it("keeps a detached worktree with a commit that is not in origin/main", () => {
    const { root, repo, quarantine } = setup();
    try {
      const wt = detach(repo, root, "det-unmerged");
      commitFile(wt, "own.txt", "own work");
      advanceMain(repo, "next.txt");
      const out = run(repo, quarantine, []);
      expect(out).toMatch(/det-unmerged \[\(detached\)\] unmerged/);
      expect(fs.existsSync(wt)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);

  it("keeps a detached worktree with a modified tracked file", () => {
    const { root, repo, quarantine } = setup();
    try {
      const wt = detach(repo, root, "det-dirty");
      advanceMain(repo, "next.txt");
      fs.appendFileSync(path.join(wt, "README.md"), "edit");
      const out = run(repo, quarantine, []);
      expect(out).toMatch(/det-dirty \[\(detached\)\] 1 modified file/);
      expect(fs.existsSync(wt)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);

  it("quarantines untracked files of a detached worktree, then removes it", () => {
    const { root, repo, quarantine } = setup();
    try {
      const wt = detach(repo, root, "det-untracked");
      advanceMain(repo, "next.txt");
      fs.writeFileSync(path.join(wt, "scratch.txt"), "keep me");
      const dry = run(repo, quarantine, ["--dry-run"]);
      expect(dry).toMatch(/would quarantine .*scratch\.txt/);
      expect(fs.existsSync(path.join(wt, "scratch.txt"))).toBe(true);
      run(repo, quarantine, []);
      expect(fs.existsSync(wt)).toBe(false);
      const moved = path.join(
        quarantine,
        `portfolio-${new Date().toISOString().slice(0, 10)}`,
        "artifacts",
        "det-untracked",
        "scratch.txt",
      );
      expect(fs.readFileSync(moved, "utf8")).toBe("keep me");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);

  it("never touches the current worktree when it is detached, or the main checkout", () => {
    const { root, repo, quarantine } = setup();
    try {
      const current = detach(repo, root, "det-current");
      advanceMain(repo, "next.txt");
      for (const flags of [["--dry-run"], []]) {
        const out = run(current, quarantine, flags);
        expect(out).toMatch(/det-current \[\(detached\)\] current worktree/);
        expect(out).toMatch(/main checkout/);
      }
      expect(fs.existsSync(current)).toBe(true);
      expect(fs.existsSync(repo)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);

  it("still removes a merged branch worktree and deletes its branch (regression)", () => {
    const { root, repo, quarantine } = setup();
    try {
      const wt = path.join(root, "br-merged");
      git(repo, "worktree", "add", "-b", "br-merged", wt, "origin/main");
      commitFile(wt, "b.txt", "b");
      git(repo, "merge", "--no-ff", "-m", "merge br", "br-merged");
      git(repo, "push", "origin", "main");
      const out = run(repo, quarantine, []);
      expect(out).toMatch(/removed .*br-merged \[br-merged\]/);
      expect(fs.existsSync(wt)).toBe(false);
      expect(git(repo, "for-each-ref", "refs/heads")).not.toMatch(/br-merged/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
