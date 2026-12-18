import { mkdirSync } from "node:fs";
import { runCodeql } from "./reference/run-codeql.ts";

function analyzeWithCodeql(
  directory: string | undefined,
  folder: string | undefined,
): void {
  if (!directory || !folder) {
    throw new Error("Usage: pnpm analyze-with-codeql <directory> <folder>");
  }
  mkdirSync(folder, { recursive: true });
  console.log(runCodeql(directory, folder));
}

try {
  analyzeWithCodeql(process.argv[2], process.argv[3]);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
