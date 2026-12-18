import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CODEQL_PACKS = fileURLToPath(new URL("../../codeql", import.meta.url));
const OPEN_REDIRECT_QUERY = join(
  CODEQL_PACKS,
  "queries",
  "HonoOpenRedirect.ql",
);
const HONO_MODELS = "poker-hardening/hono-models";

function runCodeqlCommand(command: string, codeqlArguments: string[]): void {
  const { error, status, stderr } = spawnSync(command, codeqlArguments, {
    encoding: "utf8",
  });
  if (error) {
    throw error;
  }
  if (status !== 0) {
    throw new Error(`CodeQL failed: ${stderr.trim()}`);
  }
}

/** Returns where CodeQL's SARIF report is. */
export function runCodeql(
  directory: string,
  folder: string,
  command = "codeql",
): string {
  const database = join(folder, "codeql-database");
  const reportPath = join(folder, "codeql.sarif");
  runCodeqlCommand(command, [
    "database",
    "create",
    database,
    "--language=javascript-typescript",
    `--source-root=${directory}`,
    "--overwrite",
  ]);
  runCodeqlCommand(command, [
    "database",
    "analyze",
    database,
    OPEN_REDIRECT_QUERY,
    `--additional-packs=${CODEQL_PACKS}`,
    `--model-packs=${HONO_MODELS}`,
    "--format=sarif-latest",
    `--output=${reportPath}`,
  ]);
  return reportPath;
}
