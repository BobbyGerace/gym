import { Database } from "../lib/database";
import fs from "fs";
import mockFs from "mock-fs";
import { testConfig } from "../lib/config";
import { DbController } from "./db";

const workout1 = `
  # Deadlift
  500x1@9

  # Barbell Row
  225x5,5,5 3 sets
`;

const workout2 = `
  # Front Squat
  300x5,6,7,8
`;

const badWorkout = `
  # Bench Press
  this is not a set
`;

const counts = async (db: Database) => {
  const count = async (table: string) =>
    (await db.query<{ n: number }>(`select count(*) as n from ${table}`))[0].n;
  return {
    workouts: await count("workout"),
    exercises: await count("exercise"),
    instances: await count("exercise_instance"),
    sets: await count('"set"'),
  };
};

describe("DbController", () => {
  describe("sync", () => {
    afterEach(() => {
      mockFs.restore();
    });

    test("replaces an updated workout's exercises and sets", async () => {
      mockFs({ workouts: { "2023-09-24.gym": workout1 } });

      await Database.initializeDatabase(":memory:", async (db) => {
        const dbc = new DbController(testConfig);
        await dbc.sync({ yes: true, silent: true });
        expect(await counts(db)).toEqual({
          workouts: 1,
          exercises: 2,
          instances: 2,
          sets: 10,
        });

        fs.writeFileSync("workouts/2023-09-24.gym", workout2);
        await dbc.sync({ yes: true, silent: true });
        expect(await counts(db)).toEqual({
          workouts: 1,
          exercises: 1,
          instances: 1,
          sets: 4,
        });
      });
    });

    test("writes nothing when any changed file fails to parse", async () => {
      mockFs({
        workouts: {
          "2023-09-24.gym": workout1,
          "2023-09-25.gym": badWorkout,
          "2023-09-26.gym": workout2,
          "2023-09-27.gym": badWorkout,
        },
      });

      await Database.initializeDatabase(":memory:", async (db) => {
        const sync = new DbController(testConfig).sync({
          yes: true,
          silent: true,
        });

        await expect(sync).rejects.toThrow(
          /Could not parse 2 files\. Nothing was saved\.\n2023-09-25\.gym:\n.*\n2023-09-27\.gym:/
        );
        expect(await counts(db)).toEqual({
          workouts: 0,
          exercises: 0,
          instances: 0,
          sets: 0,
        });
      });
    });

    test("keeps deleted workouts when another file fails to parse", async () => {
      mockFs({
        workouts: {
          "2023-09-24.gym": workout1,
          "2023-09-26.gym": workout2,
        },
      });

      await Database.initializeDatabase(":memory:", async (db) => {
        const dbc = new DbController(testConfig);
        await dbc.sync({ yes: true, silent: true });

        fs.unlinkSync("workouts/2023-09-24.gym");
        fs.writeFileSync("workouts/2023-09-26.gym", badWorkout);

        await expect(dbc.sync({ yes: true, silent: true })).rejects.toThrow(
          /Could not parse 1 file\./
        );
        expect((await counts(db)).workouts).toBe(2);
      });
    });
  });
});
