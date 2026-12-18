import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type pg from "pg";
import { extractFacts } from "./extract/extract-facts.ts";
import { loadCodebase } from "./extract/load-codebase.ts";
import type { AskClaude } from "./judge/ask-claude-code.ts";
import { collectEvidence } from "./judge/evidence.ts";
import { judgeCandidate } from "./judge/judge-candidate.ts";
import type { Judgment } from "./judge/request-judgment.ts";
import { findCandidates } from "./query/find-candidates.ts";
import { type JudgedCandidate, sarifReport } from "./report/sarif-report.ts";
import { type Approval, checkApprovals } from "./sanitizers/approvals.ts";

type Outcome = Judgment["outcome"];

export interface ScanResult {
  folder: string;
  reportPath: string;
  judged: JudgedCandidate[];
  counts: Record<Outcome, number>;
  lapsedApprovals: Approval[];
}

/** Creating the folder fails if it exists, so a scan can never overwrite another. */
function createScanFolder(runsFolder: string): string {
  const timestamp = new Date().toISOString().replaceAll(":", "-");
  const folder = join(runsFolder, timestamp);
  mkdirSync(runsFolder, { recursive: true });
  mkdirSync(folder);
  return folder;
}

function countOutcomes(judged: JudgedCandidate[]): Record<Outcome, number> {
  const counts = { finding: 0, cleared: 0, unjudged: 0 };
  for (const { judgment } of judged) {
    counts[judgment.outcome] += 1;
  }
  return counts;
}

export interface ScanRequest {
  directory: string;
  askClaude: AskClaude;
  database: pg.Pool;
  runsFolder: string;
  approvals?: Approval[];
}

/** Candidates are judged one at a time, because each one starts its own Claude Code. */
export async function scan({
  directory,
  askClaude,
  database,
  runsFolder,
  approvals = [],
}: ScanRequest): Promise<ScanResult> {
  const codebase = loadCodebase(directory);
  const folder = createScanFolder(runsFolder);
  const factsFolder = join(folder, "facts");

  const { recognized, lapsed } = checkApprovals(approvals, codebase, directory);
  extractFacts(codebase, directory, factsFolder, recognized);
  const candidates = findCandidates(factsFolder, join(folder, "query"));
  const judged: JudgedCandidate[] = [];
  for (const candidate of candidates) {
    const evidence = collectEvidence(candidate, codebase, directory);
    const { judgment, isReused } = await judgeCandidate(
      evidence,
      askClaude,
      database,
    );
    judged.push({ evidence, judgment, isReused });
  }

  const reportPath = join(folder, "report.sarif");
  writeFileSync(
    reportPath,
    `${JSON.stringify(sarifReport(judged), null, 2)}\n`,
  );
  return {
    folder,
    reportPath,
    judged,
    counts: countOutcomes(judged),
    lapsedApprovals: lapsed,
  };
}
