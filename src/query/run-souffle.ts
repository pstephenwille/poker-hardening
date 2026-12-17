import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { basename } from "node:path";

interface SouffleRun {
  rulePath: string;
  factsFolder: string;
  outputFolder: string;
  command?: string;
}

function isMissingProgram(error: NodeJS.ErrnoException): boolean {
  return error.code === "ENOENT";
}

export function runSouffle({
  rulePath,
  factsFolder,
  outputFolder,
  command = "souffle",
}: SouffleRun): void {
  mkdirSync(outputFolder, { recursive: true });
  const result = spawnSync(
    command,
    [`--fact-dir=${factsFolder}`, `--output-dir=${outputFolder}`, rulePath],
    { encoding: "utf8" },
  );
  if (result.error) {
    throw isMissingProgram(result.error)
      ? new Error("Soufflé is not installed. Run scripts/install-souffle.sh")
      : result.error;
  }
  if (result.status !== 0) {
    throw new Error(
      `${basename(rulePath)} failed in Soufflé:\n${result.stderr}`,
    );
  }
}
