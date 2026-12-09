import fs from "fs";
import mockFs from "mock-fs";
import { Database } from "./database";
import { testConfig } from "./config";
import { findChangedFiles } from "./findChangedFiles";
import { DbController } from "../controllers/db";

const workout = "# Deadlift\n500x1\n";
const noChanges = { created: [], updated: [], deleted: [] };

describe("findChangedFiles", () => {
  beforeEach(() => {
    mockFs({
      workouts: {
        "2023-09-24.gym": workout,
        "2023-09-26.gym": workout,
      },
    });
  });

  afterEach(() => {
    mockFs.restore();
  });

  const withSyncedDb = (fn: (db: Database) => Promise<void>) =>
    Database.initializeDatabase(":memory:", async (db) => {
      await new DbController(testConfig).sync({ yes: true, silent: true });
      await fn(db);
    });

  test("finds created, updated, and deleted files", async () => {
    await withSyncedDb(async (db) => {
      expect(await findChangedFiles(testConfig, db)).toEqual(noChanges);

      // mock-fs mtimes are in whole milliseconds, so set one explicitly
      // rather than rely on the clock ticking since the sync.
      const later = new Date(Date.now() + 1000);
      fs.writeFileSync("workouts/2023-09-24.gym", workout + "500x1\n");
      fs.utimesSync("workouts/2023-09-24.gym", later, later);
      fs.unlinkSync("workouts/2023-09-26.gym");
      fs.writeFileSync("workouts/2023-09-28.gym", workout);

      expect(await findChangedFiles(testConfig, db)).toEqual({
        created: ["2023-09-28.gym"],
        updated: ["2023-09-24.gym"],
        deleted: ["2023-09-26.gym"],
      });
    });
  });

  test("ignores reads and permission changes", async () => {
    await withSyncedDb(async (db) => {
      fs.readFileSync("workouts/2023-09-24.gym");
      fs.chmodSync("workouts/2023-09-26.gym", 0o600);

      expect(await findChangedFiles(testConfig, db)).toEqual(noChanges);
    });
  });

  test("finds a file whose mtime moved backwards", async () => {
    await withSyncedDb(async (db) => {
      const past = new Date("2020-01-01");
      fs.utimesSync("workouts/2023-09-24.gym", past, past);

      expect((await findChangedFiles(testConfig, db)).updated).toEqual([
        "2023-09-24.gym",
      ]);
    });
  });
});
