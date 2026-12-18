import { parseArgs } from "node:util";
import { compare } from "./compare.ts";
import { comparisonSummary } from "./compare-summary.ts";
import { databaseUrl, openDatabase } from "./database/open-database.ts";
import { askClaudeCode } from "./judge/ask-claude-code.ts";
import { APPROVALS_FILE, readApprovals } from "./sanitizers/approvals.ts";
import { scanSummary } from "./scan-summary.ts";

const RUNS_FOLDER = "runs";

const USAGE = "Usage: pnpm compare <directory> [--codeql-report <file>]";

async function runComparison(commandArguments: string[]): Promise<void> {
  const { positionals, values } = parseArgs({
    args: commandArguments,
    allowPositionals: true,
    options: { "codeql-report": { type: "string" } },
  });
  const [directory] = positionals;
  if (!directory || positionals.length > 1) {
    throw new Error(USAGE);
  }
  const database = await openDatabase(databaseUrl(process.env));
  try {
    const { scanResult, codeqlReportPath, comparison } = await compare({
      directory,
      askClaude: askClaudeCode,
      database,
      runsFolder: RUNS_FOLDER,
      approvals: readApprovals(APPROVALS_FILE),
      codeqlReport: values["codeql-report"],
    });
    console.log(scanSummary(scanResult, directory));
    console.log("");
    console.log(
      comparisonSummary(comparison, {
        scanner: scanResult.reportPath,
        codeql: codeqlReportPath,
      }),
    );
  } finally {
    await database.end();
  }
}

try {
  await runComparison(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
