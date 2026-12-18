import type pg from "pg";
import type { Commit } from "../commit-of.ts";
import type { Judgment, Severity } from "../judge/request-judgment.ts";
import { createFingerprinter } from "../report/fingerprints.ts";
import type { JudgedCandidate } from "../report/sarif-report.ts";

export interface RecordedResult {
  fingerprint: string;
  kind: string;
  outcome: Judgment["outcome"];
  severity: Severity | null;
  file: string;
  line: number;
  isReused: boolean;
}

export interface ScanRecord {
  codebase: string;
  commit: Commit | null;
  judgeModel: string;
  startedAt: Date;
  reportPath: string;
  results: RecordedResult[];
}

/** Fingerprints are made in the same order as the report's, so the two always agree. */
export function resultsOf(judged: JudgedCandidate[]): RecordedResult[] {
  const fingerprintOf = createFingerprinter();
  return judged.map(({ evidence, judgment, isReused }) => ({
    fingerprint: fingerprintOf(evidence),
    kind: evidence.candidate.kind,
    outcome: judgment.outcome,
    severity: judgment.outcome === "finding" ? judgment.severity : null,
    file: evidence.candidate.sink.file,
    line: evidence.candidate.sink.startLine,
    isReused,
  }));
}

async function insertScan(
  client: pg.PoolClient,
  { codebase, commit, judgeModel, startedAt, reportPath }: ScanRecord,
): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into scans
       (codebase, commit_sha, has_uncommitted_changes, judge_model, started_at, report_path)
     values ($1, $2, $3, $4, $5, $6)
     returning id`,
    [
      codebase,
      commit?.sha ?? null,
      commit?.hasUncommittedChanges ?? null,
      judgeModel,
      startedAt,
      reportPath,
    ],
  );
  const [scan] = rows;
  if (!scan) {
    throw new Error("Postgres recorded the scan but returned no id");
  }
  return scan.id;
}

async function insertResults(
  client: pg.PoolClient,
  scanId: string,
  results: RecordedResult[],
): Promise<void> {
  for (const result of results) {
    await client.query(
      `insert into scan_results
         (scan_id, fingerprint, kind, outcome, severity, file, line, is_reused)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        scanId,
        result.fingerprint,
        result.kind,
        result.outcome,
        result.severity,
        result.file,
        result.line,
        result.isReused,
      ],
    );
  }
}

/** A scan and its results are written together, so the history never holds half a scan. */
export async function recordScan(
  database: pg.Pool,
  record: ScanRecord,
): Promise<void> {
  const client = await database.connect();
  try {
    await client.query("begin");
    const scanId = await insertScan(client, record);
    await insertResults(client, scanId, record.results);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export interface PreviousScan {
  startedAt: Date;
  commitSha: string | null;
  reportPath: string;
  findings: RecordedResult[];
}

interface ResultRow {
  fingerprint: string;
  kind: string;
  outcome: RecordedResult["outcome"];
  severity: Severity | null;
  file: string;
  line: number;
  is_reused: boolean;
}

async function findingsOfScan(
  database: pg.Pool,
  scanId: string,
): Promise<RecordedResult[]> {
  const { rows } = await database.query<ResultRow>(
    `select fingerprint, kind, outcome, severity, file, line, is_reused
     from scan_results
     where scan_id = $1 and outcome = 'finding'
     order by file, line`,
    [scanId],
  );
  return rows.map(({ is_reused, ...result }) => ({
    ...result,
    isReused: is_reused,
  }));
}

export async function findPreviousScan(
  database: pg.Pool,
  codebase: string,
  startedBefore: Date,
): Promise<PreviousScan | null> {
  const { rows } = await database.query<{
    id: string;
    started_at: Date;
    commit_sha: string | null;
    report_path: string;
  }>(
    `select id, started_at, commit_sha, report_path
     from scans
     where codebase = $1 and started_at < $2
     order by started_at desc
     limit 1`,
    [codebase, startedBefore],
  );
  const [scan] = rows;
  if (!scan) {
    return null;
  }
  return {
    startedAt: scan.started_at,
    commitSha: scan.commit_sha,
    reportPath: scan.report_path,
    findings: await findingsOfScan(database, scan.id),
  };
}
