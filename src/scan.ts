import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type pg from "pg";
import { commitOf } from "./commit-of.ts";
import { findPreviousScan, recordScan, resultsOf } from "./database/scans.ts";
import { extractFacts } from "./extract/extract-facts.ts";
import { loadCodebase } from "./extract/load-codebase.ts";
import { type AskClaude, JUDGE_MODEL } from "./judge/ask-claude-code.ts";
import { collectEvidence } from "./judge/evidence.ts";
import { judgeCandidate } from "./judge/judge-candidate.ts";
import type { Judgment } from "./judge/request-judgment.ts";
import { findCandidates } from "./query/find-candidates.ts";
import { type JudgedCandidate, sarifReport } from "./report/sarif-report.ts";
import {
  type Approval,
  checkApprovals,
  codebaseName,
} from "./sanitizers/approvals.ts";
import { changesSince, type ScanChanges } from "./scan-changes.ts";

type Outcome = Judgment["outcome"];

export interface ScanResult {
  folder: string;
  reportPath: string;
  judged: JudgedCandidate[];
  counts: Record<Outcome, number>;
  lapsedApprovals: Approval[];
  changes: ScanChanges | null;
}

/** Creating the folder fails if it exists, so a scan can never overwrite another. */
function createScanFolder(runsFolder: string, startedAt: Date): string {
  const timestamp = startedAt.toISOString().replaceAll(":", "-");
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
  const startedAt = new Date();
  const codebase = loadCodebase(directory);
  const folder = createScanFolder(runsFolder, startedAt);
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
  const results = resultsOf(judged);
  const codebaseLabel = codebaseName(directory) ?? resolve(directory);
  const previousScan = await findPreviousScan(
    database,
    codebaseLabel,
    startedAt,
  );
  await recordScan(database, {
    codebase: codebaseLabel,
    commit: commitOf(directory),
    judgeModel: JUDGE_MODEL,
    startedAt,
    reportPath,
    results,
  });
  return {
    folder,
    reportPath,
    judged,
    counts: countOutcomes(judged),
    lapsedApprovals: lapsed,
    changes: previousScan && changesSince(previousScan, results),
  };
}
