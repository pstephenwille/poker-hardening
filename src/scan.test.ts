import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type pg from "pg";
import type { Log } from "sarif";
import { describe, expect, test } from "vitest";
import { commitOf } from "./commit-of.ts";
import { loadCodebase } from "./extract/load-codebase.ts";
import type { AskClaude } from "./judge/ask-claude-code.ts";
import { PRACTICE_APP } from "./planted/right-answers.ts";
import type { Approval } from "./sanitizers/approvals.ts";
import {
  codeFingerprintOf,
  findFunctionNamed,
} from "./sanitizers/named-function.ts";
import { type ScanRequest, scan } from "./scan.ts";
import {
  claudeThatAnswers,
  DECLINED,
  JUDGED_A_FINDING,
  NOT_SIGNED_IN,
} from "./testing/claude-stand-in.ts";
import { sarifProblems } from "./testing/sarif-problems.ts";
import { temporaryFolder } from "./testing/temporary-folder.ts";
import { testDatabase } from "./testing/test-database.ts";

const PLANTED_CANDIDATES = 5;

async function scanWith(
  directory: string,
  askClaude: AskClaude,
  options: Partial<ScanRequest> = {},
) {
  return scan({
    directory,
    askClaude,
    database: options.database ?? (await testDatabase()),
    runsFolder: options.runsFolder ?? temporaryFolder(),
    ...(options.approvals && { approvals: options.approvals }),
  });
}

function filesIn(folder: string): Map<string, string> {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => !path.includes("node_modules"));
  return new Map(files.map((path) => [path, readFileSync(path, "utf8")]));
}

describe("Scanning the practice app", () => {
  test("counts each candidate by its judgment", async () => {
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);

    const result = await scanWith(PRACTICE_APP, askClaude);

    expect(result.counts).toEqual({
      finding: PLANTED_CANDIDATES,
      cleared: 0,
      unjudged: 0,
    });
  });

  test("keeps the facts, the query results and a valid report together", async () => {
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);

    const { folder, reportPath } = await scanWith(PRACTICE_APP, askClaude);

    expect(readdirSync(folder).sort()).toEqual([
      "facts",
      "query",
      "report.sarif",
    ]);
    const report = JSON.parse(readFileSync(reportPath, "utf8"));
    expect(sarifProblems(report)).toEqual([]);
    expect(report.runs[0].results).toHaveLength(PLANTED_CANDIDATES);
  });

  test("leaves the app's files as they were", async () => {
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);
    const before = filesIn(PRACTICE_APP);

    await scanWith(PRACTICE_APP, askClaude);

    expect(filesIn(PRACTICE_APP)).toEqual(before);
  });

  test("leaves an earlier scan's folder as it was", async () => {
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);
    const runsFolder = temporaryFolder();
    const earlier = await scanWith(PRACTICE_APP, askClaude, { runsFolder });
    const earlierFiles = filesIn(earlier.folder);

    const later = await scanWith(PRACTICE_APP, askClaude, { runsFolder });

    expect(later.folder).not.toBe(earlier.folder);
    expect(filesIn(earlier.folder)).toEqual(earlierFiles);
  });
});

describe("When Claude declines one candidate", () => {
  test("the others are still judged", async () => {
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING, DECLINED);

    const result = await scanWith(PRACTICE_APP, askClaude);

    expect(result.counts).toEqual({
      finding: PLANTED_CANDIDATES - 1,
      cleared: 0,
      unjudged: 1,
    });
  });
});

async function recordedScans(database: pg.Pool) {
  const { rows } = await database.query(
    `select codebase, commit_sha, has_uncommitted_changes, judge_model, report_path
     from scans order by started_at`,
  );
  return rows;
}

async function recordedResults(database: pg.Pool) {
  const { rows } = await database.query(
    `select fingerprint, kind, outcome, severity, file, line, is_reused
     from scan_results order by file, line`,
  );
  return rows;
}

function reportedResults(reportPath: string) {
  const report: Log = JSON.parse(readFileSync(reportPath, "utf8"));
  return (report.runs[0]?.results ?? []).map((result) => {
    const location = result.locations?.[0]?.physicalLocation;
    return {
      fingerprint: result.partialFingerprints?.["codeOnPath/v1"],
      file: location?.artifactLocation?.uri,
      line: location?.region?.startLine,
    };
  });
}

describe("Each completed scan is recorded", () => {
  test("with the codebase's name, its commit, the judge model and where the report is", async () => {
    const database = await testDatabase();
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);

    const { reportPath } = await scanWith(PRACTICE_APP, askClaude, {
      database,
    });

    const commit = commitOf(PRACTICE_APP);
    expect(await recordedScans(database)).toEqual([
      {
        codebase: "@poker-hardening/practice-app",
        commit_sha: commit?.sha,
        has_uncommitted_changes: commit?.hasUncommittedChanges,
        judge_model: "claude-opus-5-5",
        report_path: reportPath,
      },
    ]);
  });

  test("with every result in its report, under the same fingerprint", async () => {
    const database = await testDatabase();
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);

    const { reportPath } = await scanWith(PRACTICE_APP, askClaude, {
      database,
    });

    const recorded = await recordedResults(database);
    expect(
      recorded.map(({ fingerprint, file, line }) => ({
        fingerprint,
        file,
        line,
      })),
    ).toEqual(expect.arrayContaining(reportedResults(reportPath)));
    expect(recorded).toHaveLength(PLANTED_CANDIDATES);
    expect(recorded[0]).toMatchObject({
      kind: "open-redirect",
      outcome: "finding",
      severity: "medium",
      is_reused: false,
    });
  });

  test("whether its verdicts were reused", async () => {
    const database = await testDatabase();
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);
    await scanWith(PRACTICE_APP, askClaude, { database });

    await scanWith(PRACTICE_APP, askClaude, { database });

    const reusedCounts = await database.query(
      "select count(*)::int as reused from scan_results where is_reused group by scan_id order by scan_id",
    );
    expect(reusedCounts.rows).toEqual([{ reused: PLANTED_CANDIDATES }]);
  });

  test("without a commit, and by its full path, when it is outside git and has no package.json", async () => {
    const database = await testDatabase();
    const codebase = temporaryFolder({
      "tsconfig.json": "{}",
      "main.ts": "export const greeting = 'hello';",
    });

    await scanWith(codebase, claudeThatAnswers(JUDGED_A_FINDING).askClaude, {
      database,
    });

    expect(await recordedScans(database)).toEqual([
      expect.objectContaining({
        codebase: resolve(codebase),
        commit_sha: null,
        has_uncommitted_changes: null,
      }),
    ]);
    expect(await recordedResults(database)).toEqual([]);
  });
});

describe("When Claude cannot be reached", () => {
  test("nothing is recorded", async () => {
    const database = await testDatabase();
    const { askClaude } = claudeThatAnswers(NOT_SIGNED_IN);

    await expect(
      scanWith(PRACTICE_APP, askClaude, { database }),
    ).rejects.toThrow();

    expect(await recordedScans(database)).toEqual([]);
  });

  test("the scan fails and writes no report", async () => {
    const { askClaude } = claudeThatAnswers(NOT_SIGNED_IN);
    const runsFolder = temporaryFolder();

    await expect(
      scanWith(PRACTICE_APP, askClaude, { runsFolder }),
    ).rejects.toThrow("Not logged in");

    const [folder = ""] = readdirSync(runsFolder);
    expect(existsSync(join(runsFolder, folder, "report.sarif"))).toBe(false);
  });
});

describe("Scanning code with nothing to report", () => {
  test("writes a report with no results and never asks Claude", async () => {
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);
    const codebase = temporaryFolder({
      "tsconfig.json": "{}",
      "main.ts": "export const greeting = 'hello';",
    });

    const { counts, reportPath } = await scanWith(codebase, askClaude);

    expect(counts).toEqual({ finding: 0, cleared: 0, unjudged: 0 });
    expect(prompts).toEqual([]);
    expect(
      JSON.parse(readFileSync(reportPath, "utf8")).runs[0].results,
    ).toEqual([]);
  });
});

const APPROVED_FILE = "src/same-app-path.ts";
const APPROVED_FUNCTION = "sameAppPath";

function approvalWith(codeFingerprint: string): Approval {
  return {
    codebase: "@poker-hardening/practice-app",
    file: APPROVED_FILE,
    functionName: APPROVED_FUNCTION,
    sinkKind: "open-redirect",
    codeFingerprint,
    approvedOn: "2026-12-17",
  };
}

function currentFingerprint(): string {
  const check = findFunctionNamed(
    APPROVED_FUNCTION,
    APPROVED_FILE,
    loadCodebase(PRACTICE_APP),
    PRACTICE_APP,
  );
  return check ? codeFingerprintOf(check, PRACTICE_APP) : "not found";
}

describe("When the practice app's adequate check is approved", () => {
  const folder = PRACTICE_APP;

  test("its candidate is no longer reported or sent to Claude", async () => {
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);

    const { lapsedApprovals } = await scanWith(folder, askClaude, {
      approvals: [approvalWith(currentFingerprint())],
    });

    expect(prompts).toHaveLength(PLANTED_CANDIDATES - 1);
    expect(lapsedApprovals).toEqual([]);
  });

  test("the candidate comes back once the approval has lapsed, and the scan says so", async () => {
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);
    const outdated = approvalWith("fingerprint of older code");

    const { lapsedApprovals } = await scanWith(folder, askClaude, {
      approvals: [outdated],
    });

    expect(prompts).toHaveLength(PLANTED_CANDIDATES);
    expect(lapsedApprovals).toEqual([outdated]);
  });
});

describe("Scanning the practice app a second time", () => {
  test("with nothing changed, Claude is asked nothing and every verdict is reused", async () => {
    const database = await testDatabase();
    const first = await scanWith(
      PRACTICE_APP,
      claudeThatAnswers(JUDGED_A_FINDING).askClaude,
      { database },
    );
    const { askClaude, prompts } = claudeThatAnswers(NOT_SIGNED_IN);

    const second = await scanWith(PRACTICE_APP, askClaude, { database });

    expect(prompts).toEqual([]);
    expect(second.counts).toEqual(first.counts);
    expect(second.judged.every(({ isReused }) => isReused)).toBe(true);
    const report = JSON.parse(readFileSync(second.reportPath, "utf8"));
    expect(
      report.runs[0].results.map(
        (result: { properties: object }) => result.properties,
      ),
    ).toEqual(
      Array(PLANTED_CANDIDATES).fill(
        expect.objectContaining({ severity: "medium", verdictReused: true }),
      ),
    );
  });

  test("a candidate that was unjudged is asked about again, and only that one", async () => {
    const database = await testDatabase();
    await scanWith(
      PRACTICE_APP,
      claudeThatAnswers(JUDGED_A_FINDING, DECLINED).askClaude,
      { database },
    );
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);

    const second = await scanWith(PRACTICE_APP, askClaude, { database });

    expect(prompts).toHaveLength(1);
    expect(second.counts.unjudged).toBe(0);
  });
});

describe("After a scan, the changes since the previous scan of the same codebase", () => {
  const scanThePracticeApp = (database: pg.Pool, approvals: Approval[] = []) =>
    scanWith(PRACTICE_APP, claudeThatAnswers(JUDGED_A_FINDING).askClaude, {
      database,
      approvals,
    });

  test("are unknown for the first scan", async () => {
    const database = await testDatabase();

    const { changes } = await scanThePracticeApp(database);

    expect(changes).toBeNull();
  });

  test("are nothing when every finding is the same", async () => {
    const database = await testDatabase();
    await scanThePracticeApp(database);

    const { changes } = await scanThePracticeApp(database);

    expect(changes?.newFindings).toEqual([]);
    expect(changes?.goneFindings).toEqual([]);
  });

  test("include a finding that is gone, with where it was", async () => {
    const database = await testDatabase();
    await scanThePracticeApp(database);

    const { changes } = await scanThePracticeApp(database, [
      approvalWith(currentFingerprint()),
    ]);

    expect(changes?.newFindings).toEqual([]);
    expect(changes?.goneFindings).toEqual([
      expect.objectContaining({
        file: "src/app.ts",
        line: 25,
        severity: "medium",
      }),
    ]);
  });

  test("include a finding that is new, with where it is", async () => {
    const database = await testDatabase();
    await scanThePracticeApp(database, [approvalWith(currentFingerprint())]);

    const { changes } = await scanThePracticeApp(database);

    expect(changes?.goneFindings).toEqual([]);
    expect(changes?.newFindings).toEqual([
      expect.objectContaining({
        file: "src/app.ts",
        line: 25,
        severity: "medium",
      }),
    ]);
  });

  test("ignore a scan of another codebase in between", async () => {
    const database = await testDatabase();
    const first = await scanThePracticeApp(database);
    await scanWith(
      temporaryFolder({ "tsconfig.json": "{}", "main.ts": "" }),
      claudeThatAnswers(JUDGED_A_FINDING).askClaude,
      { database },
    );

    const { changes } = await scanThePracticeApp(database);

    expect(changes?.newFindings).toEqual([]);
    expect(changes?.goneFindings).toEqual([]);
    expect(changes?.previousScan.reportPath).toBe(first.reportPath);
  });
});
