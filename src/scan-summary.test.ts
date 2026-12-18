import { describe, expect, test } from "vitest";
import type { Judgment } from "./judge/request-judgment.ts";
import type { Approval } from "./sanitizers/approvals.ts";
import type { ScanResult } from "./scan.ts";
import { scanSummary } from "./scan-summary.ts";
import { exampleEvidence } from "./testing/example-evidence.ts";

function summaryOf(
  judgments: Judgment[],
  lapsedApprovals: Approval[] = [],
  reusedCount = 0,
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
