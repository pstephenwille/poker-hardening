import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { loadCodebase } from "./extract/load-codebase.ts";
import type { AskClaude } from "./judge/ask-claude-code.ts";
import { PRACTICE_APP } from "./planted/right-answers.ts";
import type { Approval } from "./sanitizers/approvals.ts";
import {
  codeFingerprintOf,
  findFunctionNamed,
} from "./sanitizers/named-function.ts";
import { scan } from "./scan.ts";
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
  runsFolder = temporaryFolder(),
  approvals: Approval[] = [],
) {
  const database = await testDatabase();
  return scan({ directory, askClaude, database, runsFolder, approvals });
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

    const result = await scanWith(PRACTICE_APP, askClaude, temporaryFolder());

    expect(result.counts).toEqual({
      finding: PLANTED_CANDIDATES,
      cleared: 0,
      unjudged: 0,
    });
  });

  test("keeps the facts, the query results and a valid report together", async () => {
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);

    const { folder, reportPath } = await scanWith(
      PRACTICE_APP,
      askClaude,
      temporaryFolder(),
    );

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

    await scanWith(PRACTICE_APP, askClaude, temporaryFolder());

    expect(filesIn(PRACTICE_APP)).toEqual(before);
  });

  test("leaves an earlier scan's folder as it was", async () => {
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);
    const runsFolder = temporaryFolder();
    const earlier = await scanWith(PRACTICE_APP, askClaude, runsFolder);
    const earlierFiles = filesIn(earlier.folder);

    const later = await scanWith(PRACTICE_APP, askClaude, runsFolder);

    expect(later.folder).not.toBe(earlier.folder);
    expect(filesIn(earlier.folder)).toEqual(earlierFiles);
  });
});

describe("When Claude declines one candidate", () => {
  test("the others are still judged", async () => {
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING, DECLINED);

    const result = await scanWith(PRACTICE_APP, askClaude, temporaryFolder());

    expect(result.counts).toEqual({
      finding: PLANTED_CANDIDATES - 1,
      cleared: 0,
      unjudged: 1,
    });
  });
});

describe("When Claude cannot be reached", () => {
  test("the scan fails and writes no report", async () => {
    const { askClaude } = claudeThatAnswers(NOT_SIGNED_IN);
    const runsFolder = temporaryFolder();

    await expect(scanWith(PRACTICE_APP, askClaude, runsFolder)).rejects.toThrow(
      "Not logged in",
    );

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

    const { counts, reportPath } = await scanWith(
      codebase,
      askClaude,
      temporaryFolder(),
    );

    expect(counts).toEqual({ finding: 0, cleared: 0, unjudged: 0 });
    expect(prompts).toEqual([]);
    expect(
      JSON.parse(readFileSync(reportPath, "utf8")).runs[0].results,
    ).toEqual([]);
  });
});

describe("When the practice app's adequate check is approved", () => {
  const folder = PRACTICE_APP;
  const file = "src/same-app-path.ts";
  const functionName = "sameAppPath";

  function approvalWith(codeFingerprint: string): Approval {
    return {
      codebase: "@poker-hardening/practice-app",
      file,
      functionName,
      sinkKind: "open-redirect",
      codeFingerprint,
      approvedOn: "2026-12-17",
    };
  }

  function currentFingerprint(): string {
    const check = findFunctionNamed(
      functionName,
      file,
      loadCodebase(folder),
      folder,
    );
    return check ? codeFingerprintOf(check, folder) : "not found";
  }

  test("its candidate is no longer reported or sent to Claude", async () => {
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);

    const { lapsedApprovals } = await scanWith(
      folder,
      askClaude,
      temporaryFolder(),
      [approvalWith(currentFingerprint())],
    );

    expect(prompts).toHaveLength(PLANTED_CANDIDATES - 1);
    expect(lapsedApprovals).toEqual([]);
  });

  test("the candidate comes back once the approval has lapsed, and the scan says so", async () => {
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);
    const outdated = approvalWith("fingerprint of older code");

    const { lapsedApprovals } = await scanWith(
      folder,
      askClaude,
      temporaryFolder(),
      [outdated],
    );

    expect(prompts).toHaveLength(PLANTED_CANDIDATES);
    expect(lapsedApprovals).toEqual([outdated]);
  });
});
