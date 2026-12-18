import { databaseUrl, openDatabase } from "./database/open-database.ts";
import { askClaudeCode } from "./judge/ask-claude-code.ts";
import { APPROVALS_FILE, readApprovals } from "./sanitizers/approvals.ts";
import { scan } from "./scan.ts";
import { scanSummary } from "./scan-summary.ts";

const RUNS_FOLDER = "runs";

async function runScan(directory: string | undefined): Promise<void> {
  if (!directory) {
    throw new Error("Usage: pnpm scan <directory>");
  }
  const database = await openDatabase(databaseUrl(process.env));
  try {
    const result = await scan({
      directory,
      askClaude: askClaudeCode,
      database,
      runsFolder: RUNS_FOLDER,
      approvals: readApprovals(APPROVALS_FILE),
    });
    console.log(scanSummary(result, directory));
  } finally {
    await database.end();
  }
}

try {
  await runScan(process.argv[2]);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
