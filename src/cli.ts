import { askClaudeCode } from "./judge/ask-claude-code.ts";
import { readApprovals } from "./sanitizers/approvals.ts";
import { scan } from "./scan.ts";

const RUNS_FOLDER = "runs";
const APPROVALS_FILE = "recognized-sanitizers.json";

async function runScan(directory: string | undefined): Promise<void> {
  if (!directory) {
    throw new Error("Usage: pnpm scan <directory>");
  }
  const { counts, reportPath, lapsedApprovals } = await scan(
    directory,
    askClaudeCode,
    RUNS_FOLDER,
    readApprovals(APPROVALS_FILE),
  );
  for (const { functionName, file } of lapsedApprovals) {
    console.log(
      `The approval of ${functionName} in ${file} no longer applies, because its code changed or is gone.`,
    );
  }
  console.log(
    [
      `Findings: ${counts.finding}`,
      `Cleared: ${counts.cleared}`,
      `Unjudged: ${counts.unjudged}`,
      `Report: ${reportPath}`,
    ].join("\n"),
  );
}

try {
  await runScan(process.argv[2]);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
