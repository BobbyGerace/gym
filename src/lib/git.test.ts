import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { uncommittedChanges } from "./git";

describe("uncommittedChanges", () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "gym-git-"));
    fs.mkdirSync(path.join(dir, "workouts"));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("returns null outside a git repository", () => {
    expect(uncommittedChanges(path.join(dir, "workouts"))).toBeNull();
  });

  test("lists changes under the directory, untracked files included", () => {
    spawnSync("git", ["init", "-q"], { cwd: dir });
    const workouts = path.join(dir, "workouts");
    expect(uncommittedChanges(workouts)).toEqual([]);

    fs.writeFileSync(path.join(dir, "README.md"), "outside workouts");
    expect(uncommittedChanges(workouts)).toEqual([]);

    fs.writeFileSync(path.join(workouts, "2023-09-24.gym"), "# Squat\n");
    expect(uncommittedChanges(workouts)).toEqual([
      "?? workouts/2023-09-24.gym",
    ]);
  });
});
