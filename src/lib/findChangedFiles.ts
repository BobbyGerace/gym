import { Database } from "./database";
import { Config } from "./config";
import path from "path";
import fs from "fs";
import { yNPrompt } from "./prompt";
import { logger } from "./logger";

export const findChangedFiles = async (
  config: Config,
  db: Database
): Promise<{ updated: string[]; created: string[]; deleted: string[] }> => {
  const workoutPath = path.join(process.cwd(), config.workoutDir);
  // check if the directory exists
  if (!fs.existsSync(workoutPath)) {
    throw new Error(`Workout directory not found: ${workoutPath}`);
  }

  const files = fs
    .readdirSync(workoutPath)
    .filter((d) => d.match(/^\d{4}-\d{2}-\d{2}.*\.gym$/));

  // A file has changed when its mtime differs from the one recorded when it
  // was saved. Comparing a file with itself avoids clock and timezone issues,
  // and atime and ctime are ignored: reads and chmod don't change a workout.
  const savedMtimeByFileName = new Map(
    (
      await db.query<{ file_name: string; file_mtime: number | null }>(
        "select file_name, file_mtime from workout;"
      )
    ).map((row) => [row.file_name, row.file_mtime])
  );

  const created: string[] = [];
  const updated: string[] = [];
  for (const file of files) {
    const { mtimeMs } = fs.statSync(
      path.join(process.cwd(), config.workoutDir, file)
    );

    if (!savedMtimeByFileName.has(file)) created.push(file);
    else if (savedMtimeByFileName.get(file) !== mtimeMs) updated.push(file);

    savedMtimeByFileName.delete(file);
  }
  const deleted = [...savedMtimeByFileName.keys()];

  return { created, updated, deleted };
};

export const changedFilesPrompt = async (
  config: Config,
  db: Database
): Promise<boolean> => {
  const { updated, deleted, created } = await findChangedFiles(config, db);
  if (created.length + updated.length + deleted.length === 0) return false;

  logger.log("The following unsaved changes were found");
  logger.log(`  ${created.length} files created`);
  logger.log(`  ${updated.length} files updated`);
  logger.log(`  ${deleted.length} files deleted`);
  return await yNPrompt("Would you like to sync these files now?");
};
