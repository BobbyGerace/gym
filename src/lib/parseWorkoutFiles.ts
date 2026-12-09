import fs from "fs";
import path from "path";
import { Workout, parseOrThrow } from "./parser";

export type ParsedWorkoutFile = { file: string; ast: Workout; mtime: number };

// Parses every file before anything is written, so a save either writes all
// of them or reports every file that failed and writes nothing.
export const parseWorkoutFiles = (
  files: string[],
  dir = ""
): ParsedWorkoutFile[] => {
  const parsed: ParsedWorkoutFile[] = [];
  const failures: string[] = [];

  for (const file of files) {
    try {
      const filePath = path.join(dir, file);
      // Read the mtime first: an edit that lands between the two reads then
      // shows up as a change on the next sync instead of being missed.
      const { mtimeMs } = fs.statSync(filePath);
      const contents = fs.readFileSync(filePath, "utf-8");
      parsed.push({ file, ast: parseOrThrow(contents), mtime: mtimeMs });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      failures.push(`${file}:\n  ${message.split("\n").join("\n  ")}`);
    }
  }

  if (failures.length > 0) {
    const fileWord = failures.length === 1 ? "file" : "files";
    throw new Error(
      `Could not parse ${failures.length} ${fileWord}. Nothing was saved.\n${failures.join("\n")}`
    );
  }

  return parsed;
};
