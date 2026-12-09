import { Database } from "../lib/database";
import { Config } from "../lib/config";
import path from "path";
import fs from "fs";
import { yNPrompt } from "../lib/prompt";
import { PersistWorkout } from "../lib/persistWorkout";
import { parseWorkoutFiles } from "../lib/parseWorkoutFiles";
import { findChangedFiles } from "../lib/findChangedFiles";
import { logger } from "../lib/logger";

export class DbController {
  config: Config;
  constructor(config: Config) {
    this.config = config;
  }

  rebuild = async () => {
    const filePath = this.config.databaseFile;
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    logger.log("Initializing database...");
    await Database.initializeDatabase(filePath);
    logger.log("Syncing database...");
    if (await this.sync({ yes: true })) {
      logger.log("Database successfully rebuilt.");
    }
  };

  sync = async (options: {
    yes?: boolean;
    silent?: boolean;
  }): Promise<boolean> => {
    const log: (s: string) => void =
      options.silent && options.yes ? (s) => {} : (s) => logger.log(s);

    return await Database.open(this.config.databaseFile, async (db) => {
      const { created, updated, deleted } = await findChangedFiles(
        this.config,
        db
      );

      if (deleted.length + updated.length + created.length === 0) {
        log("Already up to date.");
        return true;
      }

      log("The following changes will be made:");
      log(`  ${created.length} files created`);
      log(`  ${updated.length} files updated`);
      log(`  ${deleted.length} files deleted`);

      const confirmed = options.yes || (await yNPrompt("Continue?"));
      if (!confirmed) return false;

      const workouts = parseWorkoutFiles(
        updated.concat(created),
        path.join(process.cwd(), this.config.workoutDir)
      );

      const persist = new PersistWorkout(db, this.config);
      await db.withTransaction(async () => {
        for (const file of deleted) {
          await persist.deleteWorkout(file);
        }
        await persist.saveWorkouts(workouts);
      });

      log("Database synced successfully.");
      return true;
    });
  };
}
