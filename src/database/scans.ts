import type pg from "pg";
import type { Commit } from "../commit-of.ts";
import { createFingerprinter } from "../report/fingerprints.ts";
import type { JudgedCandidate } from "../report/sarif-report.ts";

export interface ScanRecord {
  codebase: string;
  commit: Commit | null;
  judgeModel: string;
  startedAt: Date;
  reportPath: string;
  judged: JudgedCandidate[];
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

/** Fingerprints are made in the same order as the report's, so the two always agree. */
async function insertResults(
  client: pg.PoolClient,
  scanId: string,
  judged: JudgedCandidate[],
): Promise<void> {
  const fingerprintOf = createFingerprinter();
  for (const { evidence, judgment, isReused } of judged) {
    const { kind, sink } = evidence.candidate;
    await client.query(
      `insert into scan_results
         (scan_id, fingerprint, kind, outcome, severity, file, line, is_reused)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        scanId,
        fingerprintOf(evidence),
        kind,
        judgment.outcome,
        judgment.outcome === "finding" ? judgment.severity : null,
        sink.file,
        sink.startLine,
        isReused,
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
    await insertResults(client, scanId, record.judged);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
