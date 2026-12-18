import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CODEQL_PACKS = fileURLToPath(new URL("../../codeql", import.meta.url));
/** CodeQL's own client-side queries already know React and the DOM. Its server-side redirect query needs ours, for Hono. */
const QUERIES = [
  join(CODEQL_PACKS, "queries", "HonoOpenRedirect.ql"),
  "codeql/javascript-queries:Security/CWE-079/Xss.ql",
  "codeql/javascript-queries:Security/CWE-601/ClientSideUrlRedirect.ql",
];
const FRAMEWORK_MODELS = "poker-hardening/framework-models";

const ERROR_PREFIX = "ERROR: ";

/** CodeQL logs its progress to standard error too, so only its error lines are passed on. */
function reasonIn(stderr: string): string {
  const errors = stderr
    .split("\n")
    .filter((line) => line.startsWith(ERROR_PREFIX))
    .map((line) => line.slice(ERROR_PREFIX.length));
  return errors.length > 0 ? errors.join(" ") : stderr.trim();
}

const NOT_INSTALLED = "CodeQL is not installed. Run scripts/install-codeql.sh";

const isMissingProgram = (error: Error | undefined) =>
  (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";

export function checkCodeqlInstalled(command = "codeql"): void {
  const { error } = spawnSync(command, ["version", "--format=terse"]);
  if (isMissingProgram(error)) {
    throw new Error(NOT_INSTALLED);
  }
  if (error) {
    throw error;
  }
}

function runCodeqlCommand(
  command: string,
  codeqlArguments: string[],
  directory: string,
): void {
  const { error, status, stderr } = spawnSync(command, codeqlArguments, {
    encoding: "utf8",
  });
  if (isMissingProgram(error)) {
    throw new Error(NOT_INSTALLED);
  }
  if (error) {
    throw error;
  }
  if (status !== 0) {
    throw new Error(
      `CodeQL could not analyze ${directory}: ${reasonIn(stderr)}`,
    );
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
  runCodeqlCommand(
    command,
    [
      "database",
      "create",
      database,
      "--language=javascript-typescript",
      `--source-root=${directory}`,
      "--overwrite",
    ],
    directory,
  );
  runCodeqlCommand(
    command,
    [
      "database",
      "analyze",
      database,
      ...QUERIES,
      `--additional-packs=${CODEQL_PACKS}`,
      `--model-packs=${FRAMEWORK_MODELS}`,
      "--format=sarif-latest",
      `--output=${reportPath}`,
    ],
    directory,
  );
  return reportPath;
}
