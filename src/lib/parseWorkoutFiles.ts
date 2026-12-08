import fs from "fs";
import path from "path";
import { Workout, parseOrThrow } from "./parser";

// Parses every file before anything is written, so a save either writes all
// of them or reports every file that failed and writes nothing.
export const parseWorkoutFiles = (
  files: string[],
  dir = ""
): { file: string; ast: Workout }[] => {
  const parsed: { file: string; ast: Workout }[] = [];
  const failures: string[] = [];

  for (const file of files) {
    try {
      const contents = fs.readFileSync(path.join(dir, file), "utf-8");
      parsed.push({ file, ast: parseOrThrow(contents) });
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
