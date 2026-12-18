import { compare } from "./compare.ts";
import { comparisonSummary } from "./compare-summary.ts";
import { databaseUrl, openDatabase } from "./database/open-database.ts";
import { askClaudeCode } from "./judge/ask-claude-code.ts";
import { APPROVALS_FILE, readApprovals } from "./sanitizers/approvals.ts";
import { scanSummary } from "./scan-summary.ts";

const RUNS_FOLDER = "runs";

async function runComparison(directory: string | undefined): Promise<void> {
  if (!directory) {
    throw new Error("Usage: pnpm compare <directory>");
  }
  const database = await openDatabase(databaseUrl(process.env));
  try {
    const { scanResult, codeqlReportPath, comparison } = await compare({
      directory,
      askClaude: askClaudeCode,
      database,
      runsFolder: RUNS_FOLDER,
      approvals: readApprovals(APPROVALS_FILE),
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
  await runComparison(process.argv[2]);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
