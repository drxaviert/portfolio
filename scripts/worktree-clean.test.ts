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
  it("never lists the main checkout, the current worktree or detached/fresh worktrees", () => {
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

      expect(removals.some((line) => line.startsWith(posix(merged)))).toBe(true);
      for (const protectedPath of [repo, current, fresh, detached]) {
        expect(
          removals.some((line) => line.startsWith(posix(protectedPath))),
        ).toBe(false);
      }
      expect(stdout).toMatch(/main checkout/);
      expect(stdout).toMatch(/current worktree/);
      expect(stdout).toMatch(/detached HEAD/);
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
      git(repo, "worktree", "lock", "--reason", "claude agent (pid 42)", locked);

      for (const flags of [["--dry-run"], []]) {
        const stdout = execFileSync(process.execPath, [scriptPath, ...flags], {
          cwd: repo,
          encoding: "utf8",
        });
        expect(stdout).toMatch(/locked \(claude agent \(pid 42\)\)/);
        expect(stdout).not.toMatch(/would remove .*locked/i);
        expect(stdout).not.toMatch(/^\s+removed .*locked/im);
        expect(fs.existsSync(locked)).toBe(true);
        expect(git(repo, "worktree", "list", "--porcelain")).toMatch(/^locked /m);
      }
    } finally {
      git(repo, "worktree", "unlock", locked);
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
