import type { Log } from "sarif";
import { describe, expect, test } from "vitest";
import type { Evidence } from "../judge/evidence.ts";
import type { Judgment } from "../judge/request-judgment.ts";
import type { JudgedCandidate } from "../report/sarif-report.ts";
import { exampleEvidence } from "../testing/example-evidence.ts";
import { compareWithCodeql } from "./compare-with-codeql.ts";

const FINDING: Judgment = {
  outcome: "finding",
  severity: "medium",
  reasoning: "Any site is accepted.",
};
const CLEARED: Judgment = {
  outcome: "cleared",
  reasoning: "Only paths in the app are accepted.",
  suggestedSanitizer: null,
};

function redirectAt(file: string, line: number): Evidence {
  const evidence = exampleEvidence();
  const sink = {
    ...evidence.candidate.sink,
    file,
    startLine: line,
    endLine: line,
  };
  return { ...evidence, candidate: { ...evidence.candidate, sink } };
}

const judgedAt = (line: number, judgment: Judgment): JudgedCandidate => ({
  evidence: redirectAt("src/app.ts", line),
  judgment,
  isReused: false,
});

function codeqlReporting(...lines: number[]): Log {
  return {
    version: "2.1.0",
    runs: [
      {
        tool: { driver: { name: "CodeQL" } },
        results: lines.map((line) => ({
          ruleId: "poker-hardening/server-side-unvalidated-url-redirection",
          message: {
            text: "Untrusted URL redirection depends on a user-provided value.",
          },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: "src/app.ts" },
                region: { startLine: line, startColumn: 21 },
              },
            },
          ],
        })),
      },
    ],
  };
}

describe("Comparing the scanner's results with CodeQL's, redirect by redirect", () => {
  test("a finding that CodeQL reports too is listed once, as reported by both", () => {
    expect(
      compareWithCodeql([judgedAt(16, FINDING)], codeqlReporting(16)),
    ).toEqual([
      {
        file: "src/app.ts",
        line: 16,
        scanner: "finding",
        codeql: "reported",
        whoReports: "both",
      },
    ]);
  });

  test("a finding that CodeQL doesn't report is listed as only the scanner's", () => {
    expect(
      compareWithCodeql([judgedAt(21, FINDING)], codeqlReporting()),
    ).toEqual([
      expect.objectContaining({
        line: 21,
        codeql: "not reported",
        whoReports: "scanner",
      }),
    ]);
  });

  test("a redirect that was never a candidate, but CodeQL reports, is listed as only CodeQL's", () => {
    expect(compareWithCodeql([], codeqlReporting(30))).toEqual([
      {
        file: "src/app.ts",
        line: 30,
        scanner: "no candidate",
        codeql: "reported",
        whoReports: "codeql",
      },
    ]);
  });

  test("a redirect the scanner cleared, but CodeQL reports, is listed as only CodeQL's", () => {
    expect(
      compareWithCodeql([judgedAt(25, CLEARED)], codeqlReporting(25)),
    ).toEqual([
      expect.objectContaining({
        line: 25,
        scanner: "cleared",
        whoReports: "codeql",
      }),
    ]);
  });

  test("a redirect the scanner cleared and CodeQL doesn't report is listed as reported by neither", () => {
    expect(
      compareWithCodeql([judgedAt(25, CLEARED)], codeqlReporting()),
    ).toEqual([
      expect.objectContaining({
        line: 25,
        codeql: "not reported",
        whoReports: "neither",
      }),
    ]);
  });

  test("a redirect with several candidates takes the most serious answer", () => {
    const compared = compareWithCodeql(
      [judgedAt(16, CLEARED), judgedAt(16, FINDING), judgedAt(16, CLEARED)],
      codeqlReporting(),
    );

    expect(compared).toEqual([
      expect.objectContaining({
        line: 16,
        scanner: "finding",
        whoReports: "scanner",
      }),
    ]);
  });

  test("redirects are listed in order of file and line", () => {
    const compared = compareWithCodeql(
      [judgedAt(21, FINDING), judgedAt(16, FINDING)],
      codeqlReporting(18, 16),
    );

    expect(compared.map(({ line }) => line)).toEqual([16, 18, 21]);
  });
});
