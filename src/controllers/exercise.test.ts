import { Database } from "../lib/database";
import fs from "fs";
import mockFs from "mock-fs";
import { testConfig } from "../lib/config";
import { ExerciseController } from "./exercise";
import { DbController } from "./db";
import { Exercise } from "../lib/exercise";
import { findChangedFiles } from "../lib/findChangedFiles";
import { uncommittedChanges } from "../lib/git";
import { yNPrompt } from "../lib/prompt";

// mock-fs files aren't visible to a real git process, so stub git out. By
// default the workouts are in a clean repository.
jest.mock("../lib/git", () => ({ uncommittedChanges: jest.fn() }));
jest.mock("../lib/prompt", () => ({ yNPrompt: jest.fn() }));

const workout1 = `
  ---
  hello: world
  ---

  # Deadlift
  500x1@9

  # Barbell Row
  225x5,5,5 3 sets
`;

const workout2 = `
  ---
  hello: world
  ---

  # Lateral Raise
  20x10,10,10

  # Front Squat
  300x5,6,7,8

  # Barbell Row
  135x12,12,12
`;

const workout3 = `
  ---
  hello: world
  ---

  # Front Squat
  300x5,6,7,8

  & deadlift
  500x1@9

  # Barbell Row
  135x12,12,12
`;

describe("ExerciseController", () => {
  beforeEach(() => {
    jest.mocked(uncommittedChanges).mockReset().mockReturnValue([]);
    jest.mocked(yNPrompt).mockReset();
  });

  describe("rename", () => {
    beforeEach(() => {
      mockFs({
        workouts: {
          "2023-09-24.gym": workout1,
          "2023-09-26.gym": workout2,
          "2023-09-28.gym": workout3,
        },
      });
    });

    afterEach(() => {
      mockFs.restore();
    });

    test("renames the exercise", async () => {
      await Database.initializeDatabase(":memory:", async (db) => {
        await new DbController(testConfig).sync({ yes: true, silent: true });
        const exercise = new Exercise(testConfig, db);

        // Get deadlift for comparison later
        const deadliftOld = await exercise.getExerciseByName("Deadlift");
        expect(deadliftOld).not.toBeNull();
        if (!deadliftOld) throw "exercise not found";

        await new ExerciseController(testConfig).rename(
          "Deadlift",
          "Sumo Deadlift",
          {}
        );

        // Make sure dealift is properly cleared
        const deadlift = await exercise.getExerciseByName("Deadlift");
        expect(deadlift).toBeNull();

        // Make sure sumo exists
        const sumo = await exercise.getExerciseByName("Sumo Deadlift");
        expect(sumo).not.toBeNull();
        if (!sumo) throw "exercise not found";
        const sumoHistory = await exercise.getHistory(sumo.id, 100);
        expect(sumoHistory.length).toBe(2);

        // Make sure the id is the same
        expect(sumo.id).toBe(deadliftOld.id);

        // Make sure the files are properly replaced
        const file1: string = fs.readFileSync(
          "workouts/2023-09-24.gym",
          "utf-8"
        );
        expect(/^\s*# Sumo Deadlift/gim.test(file1)).toBe(true);
        expect(/^\s*# Deadlift/gim.test(file1)).toBe(false);

        const file3: string = fs.readFileSync(
          "workouts/2023-09-28.gym",
          "utf-8"
        );
        expect(/^\s*& Sumo Deadlift/m.test(file3)).toBe(true);
        expect(/^\s*& deadlift/m.test(file3)).toBe(false);

        // make sure file2 is untouched
        const file2: string = fs.readFileSync(
          "workouts/2023-09-26.gym",
          "utf-8"
        );
        expect(file2).toBe(workout2);
      });
    });

    test("leaves the renamed workouts in sync", async () => {
      await Database.initializeDatabase(":memory:", async (db) => {
        await new DbController(testConfig).sync({ yes: true, silent: true });
        await new ExerciseController(testConfig).rename(
          "Deadlift",
          "Sumo Deadlift",
          {}
        );

        expect(await findChangedFiles(testConfig, db)).toEqual({
          created: [],
          updated: [],
          deleted: [],
        });
      });
    });

    test("picks up edits made right after a rename", async () => {
      await Database.initializeDatabase(":memory:", async (db) => {
        await new DbController(testConfig).sync({ yes: true, silent: true });
        await new ExerciseController(testConfig).rename(
          "Deadlift",
          "Sumo Deadlift",
          {}
        );

        // mock-fs mtimes are in whole milliseconds, so set one explicitly
        // rather than rely on the clock ticking between the two writes.
        const later = new Date(Date.now() + 1000);
        fs.appendFileSync("workouts/2023-09-24.gym", "\n# Curl\n30x10\n");
        fs.utimesSync("workouts/2023-09-24.gym", later, later);
        const { updated } = await findChangedFiles(testConfig, db);
        expect(updated).toEqual(["2023-09-24.gym"]);
      });
    });

    test("refuses while the workouts have uncommitted changes", async () => {
      jest
        .mocked(uncommittedChanges)
        .mockReturnValue([" M workouts/2023-09-24.gym"]);

      await Database.initializeDatabase(":memory:", async (db) => {
        await new DbController(testConfig).sync({ yes: true, silent: true });

        await expect(
          new ExerciseController(testConfig).rename(
            "Deadlift",
            "Sumo Deadlift",
            {}
          )
        ).rejects.toThrow(
          "./workouts has uncommitted changes. Commit or stash them first, so git can undo the rename:\n M workouts/2023-09-24.gym"
        );

        const exercise = new Exercise(testConfig, db);
        expect(await exercise.getExerciseByName("Deadlift")).not.toBeNull();
        expect(fs.readFileSync("workouts/2023-09-24.gym", "utf-8")).toBe(
          workout1
        );
      });
    });

    test("asks before renaming without git, and stops on no", async () => {
      jest.mocked(uncommittedChanges).mockReturnValue(null);
      jest.mocked(yNPrompt).mockResolvedValue(false);
      jest.spyOn(console, "log").mockImplementation();

      await Database.initializeDatabase(":memory:", async (db) => {
        await new DbController(testConfig).sync({ yes: true, silent: true });
        await new ExerciseController(testConfig).rename(
          "Deadlift",
          "Sumo Deadlift",
          {}
        );

        expect(yNPrompt).toHaveBeenCalledWith("Continue?");
        const exercise = new Exercise(testConfig, db);
        expect(await exercise.getExerciseByName("Deadlift")).not.toBeNull();
        expect(fs.readFileSync("workouts/2023-09-24.gym", "utf-8")).toBe(
          workout1
        );
      });
    });

    test("renames without git when the user says yes", async () => {
      jest.mocked(uncommittedChanges).mockReturnValue(null);
      jest.mocked(yNPrompt).mockResolvedValue(true);
      jest.spyOn(console, "log").mockImplementation();

      await Database.initializeDatabase(":memory:", async (db) => {
        await new DbController(testConfig).sync({ yes: true, silent: true });
        await new ExerciseController(testConfig).rename(
          "Deadlift",
          "Sumo Deadlift",
          {}
        );

        const exercise = new Exercise(testConfig, db);
        expect(await exercise.getExerciseByName("Sumo Deadlift")).not.toBeNull();
        expect(
          fs.readFileSync("workouts/2023-09-24.gym", "utf-8")
        ).toContain("# Sumo Deadlift");
      });
    });

    test("keeps the old name in the database when a file write fails", async () => {
      await Database.initializeDatabase(":memory:", async (db) => {
        await new DbController(testConfig).sync({ yes: true, silent: true });

        const writeFileSync = fs.writeFileSync;
        let writes = 0;
        const spy = jest
          .spyOn(fs, "writeFileSync")
          .mockImplementation((file: any, data: any, options?: any) => {
            if (++writes === 2) throw new Error("disk full");
            writeFileSync(file, data, options);
          });

        try {
          await expect(
            new ExerciseController(testConfig).rename(
              "Deadlift",
              "Sumo Deadlift",
              {}
            )
          ).rejects.toThrow("disk full");
        } finally {
          spy.mockRestore();
        }

        const exercise = new Exercise(testConfig, db);
        expect(await exercise.getExerciseByName("Deadlift")).not.toBeNull();
        expect(await exercise.getExerciseByName("Sumo Deadlift")).toBeNull();
      });
    });

    test("Fails if the exercise already exists", async () => {
      await Database.initializeDatabase(":memory:", async (db) => {
        await new DbController(testConfig).sync({ yes: true, silent: true });
        const exercise = new Exercise(testConfig, db);

        // Get deadlift for comparison later
        const deadliftOld = await exercise.getExerciseByName("Deadlift");
        if (!deadliftOld) throw "exercise not found";

        await expect(
          async () =>
            await new ExerciseController(testConfig).rename(
              "Deadlift",
              "Front Squat",
              {}
            )
        ).rejects.toThrow(
          "Exercise already exists: Front Squat. Use --merge to merge histories"
        );
      });
    });

    test("merges if --merge is specified", async () => {
      await Database.initializeDatabase(":memory:", async (db) => {
        await new DbController(testConfig).sync({ yes: true, silent: true });
        const exercise = new Exercise(testConfig, db);

        // Make sure dealift is properly cleared
        const deadlift = await exercise.getExerciseByName("Deadlift");
        expect(deadlift).not.toBeNull();
        if (!deadlift) throw "exercise not found";

        // Make sure Front Squat exists
        const lateralRaise = await exercise.getExerciseByName("Lateral Raise");
        expect(lateralRaise).not.toBeNull();
        if (!lateralRaise) throw "exercise not found";

        await new ExerciseController(testConfig).rename(
          "Deadlift",
          "Lateral Raise",
          { merge: true }
        );

        // Make sure dealift is properly cleared
        const deadlift2 = await exercise.getExerciseByName("Deadlift");
        expect(deadlift2).toBeNull();

        const lateralRaiseHistory = await exercise.getHistory(
          lateralRaise.id,
          100
        );
        expect(lateralRaiseHistory.length).toBe(3);

        // Make sure the files are properly replaced
        const file1: string = fs.readFileSync(
          "workouts/2023-09-24.gym",
          "utf-8"
        );
        expect(/^\s*# Lateral Raise/gim.test(file1)).toBe(true);
        expect(/^\s*# Deadlift/gim.test(file1)).toBe(false);

        const file3: string = fs.readFileSync(
          "workouts/2023-09-28.gym",
          "utf-8"
        );
        expect(/^\s*& Lateral Raise/m.test(file3)).toBe(true);
        expect(/^\s*& deadlift/m.test(file3)).toBe(false);

        // make sure file2 is untouched
        const file2: string = fs.readFileSync(
          "workouts/2023-09-26.gym",
          "utf-8"
        );
        expect(file2).toBe(workout2);
      });
    });
  });

  describe("rename matching", () => {
    afterEach(() => {
      mockFs.restore();
    });

    // Renames oldName in a set of workout files and returns their new contents.
    const renameIn = async (
      files: Record<string, string>,
      oldName: string,
      newName: string
    ) => {
      mockFs({ workouts: files });
      await Database.initializeDatabase(":memory:", async () => {
        await new DbController(testConfig).sync({ yes: true, silent: true });
        await new ExerciseController(testConfig).rename(oldName, newName, {});
      });
      return Object.keys(files).map((f) =>
        fs.readFileSync(`workouts/${f}`, "utf-8")
      );
    };

    test("only renames exact name matches, not names it is a prefix of", async () => {
      const files = {
        "2023-09-24.gym": "# Squat\n225x5\n# Squat Jumps\nBWx10\n",
        "2023-09-25.gym": "# Bench Press\n135x5\n& squat   \n135x5\n",
        "2023-09-26.gym": "# Squat // heavy day\n315x1\n",
      };

      expect(await renameIn(files, "Squat", "Back Squat")).toEqual([
        "# Back Squat\n225x5\n# Squat Jumps\nBWx10\n",
        "# Bench Press\n135x5\n& Back Squat   \n135x5\n",
        "# Back Squat // heavy day\n315x1\n",
      ]);
    });

    test("treats regex characters in names literally", async () => {
      const files = {
        "2023-09-24.gym": "# D.B. Row (1-arm)\n80x10\n# DxBx Row (1-arm)\n80x10\n",
      };

      expect(await renameIn(files, "D.B. Row (1-arm)", "Row $1 $&")).toEqual([
        "# Row $1 $&\n80x10\n# DxBx Row (1-arm)\n80x10\n",
      ]);
    });

    test("handles CRLF line endings", async () => {
      const files = {
        "2023-09-24.gym": "# Squat\r\n225x5\r\n# Squat Jumps\r\nBWx10\r\n",
      };

      expect(await renameIn(files, "Squat", "Back Squat")).toEqual([
        "# Back Squat\r\n225x5\r\n# Squat Jumps\r\nBWx10\r\n",
      ]);
    });
  });
});
