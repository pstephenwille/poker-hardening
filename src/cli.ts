import Anthropic from "@anthropic-ai/sdk";
import { scan } from "./scan.ts";

const RUNS_FOLDER = "runs";

async function runScan(directory: string | undefined): Promise<void> {
  if (!directory) {
    throw new Error("Usage: pnpm scan <directory>");
  }
  const { counts, reportPath } = await scan(
    directory,
    new Anthropic(),
    RUNS_FOLDER,
  );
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
