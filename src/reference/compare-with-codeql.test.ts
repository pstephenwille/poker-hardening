import type { Log } from "sarif";
import { describe, expect, test } from "vitest";
import type { SinkKind } from "../extract/roles.ts";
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

const SERVER_SIDE_REDIRECT =
  "poker-hardening/server-side-unvalidated-url-redirection";
const CLIENT_SIDE_REDIRECT = "js/client-side-unvalidated-url-redirection";
const XSS = "js/xss";

const codeqlReporting = (...lines: number[]) =>
  codeqlReportingRules(
    ...lines.map((line) => ({ ruleId: SERVER_SIDE_REDIRECT, line })),
  );

interface CodeqlResult {
  ruleId: string;
  line: number;
}

function codeqlReportingRules(...reported: CodeqlResult[]): Log {
  return {
    version: "2.1.0",
    runs: [
      {
        tool: { driver: { name: "CodeQL" } },
        results: reported.map(({ ruleId, line }) => ({
          ruleId,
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
        kind: "open-redirect",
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
        kind: "open-redirect",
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

function judgedOfKind(
  line: number,
  kind: SinkKind,
  judgment: Judgment,
): JudgedCandidate {
  const judged = judgedAt(line, judgment);
  const { evidence } = judged;
  return {
    ...judged,
    evidence: { ...evidence, candidate: { ...evidence.candidate, kind } },
  };
}

describe("Comparing results of both kinds", () => {
  test("a navigation that both report as both kinds is listed twice, each as reported by both", () => {
    const compared = compareWithCodeql(
      [
        judgedOfKind(7, "open-redirect", FINDING),
        judgedOfKind(7, "xss", FINDING),
      ],
      codeqlReportingRules(
        { ruleId: CLIENT_SIDE_REDIRECT, line: 7 },
        { ruleId: XSS, line: 7 },
      ),
    );

    expect(
      compared.map(
        ({ line, kind, whoReports }) => `${line} ${kind} ${whoReports}`,
      ),
    ).toEqual(["7 open-redirect both", "7 xss both"]);
  });

  test("CodeQL's XSS result doesn't match the scanner's open redirect at the same line", () => {
    const compared = compareWithCodeql(
      [judgedOfKind(9, "open-redirect", FINDING)],
      codeqlReportingRules({ ruleId: XSS, line: 9 }),
    );

    expect(
      compared.map(
        ({ line, kind, whoReports }) => `${line} ${kind} ${whoReports}`,
      ),
    ).toEqual(["9 open-redirect scanner", "9 xss codeql"]);
  });

  test("a CodeQL rule of no known kind stops the comparison, naming the rule", () => {
    expect(() =>
      compareWithCodeql(
        [],
        codeqlReportingRules({ ruleId: "js/sql-injection", line: 3 }),
      ),
    ).toThrow("CodeQL's rule js/sql-injection has no kind in the comparison");
  });
});
