import { spawnSync } from "child_process";

// Lists uncommitted changes under dir, untracked files included, as
// `git status --porcelain` lines. Returns null when dir is not in a git
// repository or git is not installed.
export const uncommittedChanges = (dir: string): string[] | null => {
  const result = spawnSync(
    "git",
    ["status", "--porcelain", "--untracked-files=all", "--", "."],
    { cwd: dir, encoding: "utf-8" }
  );
  if (result.error || result.status !== 0) return null;
  return result.stdout.split("\n").filter((line) => line !== "");
};
