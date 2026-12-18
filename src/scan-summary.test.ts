import { describe, expect, test } from "vitest";
import type { PreviousScan, RecordedResult } from "./database/scans.ts";
import type { Judgment, Severity } from "./judge/request-judgment.ts";
import type { Approval } from "./sanitizers/approvals.ts";
import type { ScanResult } from "./scan.ts";
import type { ScanChanges } from "./scan-changes.ts";
import { scanSummary } from "./scan-summary.ts";
import { exampleEvidence } from "./testing/example-evidence.ts";

function summaryOf(
  judgments: Judgment[],
  lapsedApprovals: Approval[] = [],
  reusedCount = 0,
  changes: ScanChanges | null = null,
) {
  const result: ScanResult = {
    folder: "runs/one",
    reportPath: "runs/one/report.sarif",
    judged: judgments.map((judgment, index) => ({
      evidence: exampleEvidence(),
      judgment,
      isReused: index < reusedCount,
    })),
    counts: { finding: 1, cleared: 2, unjudged: 3 },
    lapsedApprovals,
    changes,
  };
  return scanSummary(result, "../app");
}

const clearedBy = (functionName: string): Judgment => ({
  outcome: "cleared",
  reasoning: "",
  suggestedSanitizer: { file: "src/path.ts", functionName },
});

describe("What a scan prints", () => {
  test("is the three counts and the report, when there is nothing else to say", () => {
    expect(summaryOf([])).toBe(
      [
        "Findings: 1",
        "Cleared: 2",
        "Unjudged: 3",
        "Reused verdicts: 0",
        "No earlier scan of this codebase to compare with.",
        "Report: runs/one/report.sarif",
      ].join("\n"),
    );
  });

  test("counts the verdicts reused from earlier scans", () => {
    const judgments = [
      clearedBy("first"),
      clearedBy("second"),
      clearedBy("third"),
    ];

    expect(summaryOf(judgments, [], 2)).toContain("Reused verdicts: 2\n");
  });

  test("includes the command that approves a suggested sanitizer", () => {
    expect(summaryOf([clearedBy("localPath")])).toContain(
      "Claude suggests trusting localPath. To read its code and decide, run:\n  pnpm approve-sanitizer ../app src/path.ts localPath",
    );
  });

  test("mentions a sanitizer once, even if several candidates suggest it", () => {
    const summary = summaryOf([
      clearedBy("localPath"),
      clearedBy("localPath"),
      clearedBy("homePath"),
    ]);

    expect(summary.match(/Claude suggests trusting \w+/g)).toEqual([
      "Claude suggests trusting localPath",
      "Claude suggests trusting homePath",
    ]);
  });

  test("says which approvals no longer apply", () => {
    const lapsed: Approval = {
      codebase: "app",
      file: "src/path.ts",
      functionName: "localPath",
      sinkKind: "open-redirect",
      codeFingerprint: "",
      approvedOn: "2026-12-17",
    };

    expect(summaryOf([], [lapsed])).toContain(
      "The approval of localPath in src/path.ts no longer applies, because its code changed or is gone.",
    );
  });
});

describe("What a scan prints about the previous scan of the same codebase", () => {
  const previousScan: PreviousScan = {
    startedAt: new Date("2026-12-18T00:52:02.322Z"),
    commitSha: "b2fa435c0ffee",
    reportPath: "runs/before/report.sarif",
    findings: [],
  };
  const findingAt = (line: number, severity: Severity): RecordedResult => ({
    fingerprint: `fingerprint of line ${line}`,
    kind: "open-redirect",
    outcome: "finding",
    severity,
    file: "src/app.ts",
    line,
    isReused: false,
  });
  const summaryWith = (changes: ScanChanges) => summaryOf([], [], 0, changes);

  test("says when no finding is new or gone", () => {
    const output = summaryWith({
      previousScan,
      newFindings: [],
      goneFindings: [],
    });

    expect(output).toContain(
      "Since the previous scan (2026-12-18 00:52 UTC, at b2fa435): no findings are new or gone\n",
    );
  });

  test("lists each new finding and each gone one, with where it is", () => {
    const output = summaryWith({
      previousScan,
      newFindings: [findingAt(16, "medium")],
      goneFindings: [findingAt(25, "high")],
    });

    expect(output).toContain(
      [
        "Since the previous scan (2026-12-18 00:52 UTC, at b2fa435):",
        "  New finding: src/app.ts:16 (medium)",
        "  Finding gone: src/app.ts:25 (high)",
      ].join("\n"),
    );
  });

  test("leaves out the commit when the previous scan had none", () => {
    const output = summaryWith({
      previousScan: { ...previousScan, commitSha: null },
      newFindings: [],
      goneFindings: [],
    });

    expect(output).toContain(
      "Since the previous scan (2026-12-18 00:52 UTC): ",
    );
  });
});
