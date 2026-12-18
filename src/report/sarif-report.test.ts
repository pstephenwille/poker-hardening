import { describe, expect, test } from "vitest";
import { questionFingerprintOf } from "../judge/ask-claude-code.ts";
import { buildPrompt } from "../judge/prompt.ts";
import type { Judgment, Severity } from "../judge/request-judgment.ts";
import { exampleEvidence } from "../testing/example-evidence.ts";
import { sarifProblems } from "../testing/sarif-problems.ts";
import { sarifReport } from "./sarif-report.ts";

const reportOn = (...judgments: Judgment[]) =>
  sarifReport(
    judgments.map((judgment) => ({
      evidence: exampleEvidence(),
      judgment,
      isReused: false,
    })),
  );

const resultsFor = (...judgments: Judgment[]) =>
  reportOn(...judgments).runs[0]?.results;

const finding = (severity: Severity): Judgment => ({
  outcome: "finding",
  severity,
  reasoning: "Any site is accepted.",
});
const cleared: Judgment = {
  outcome: "cleared",
  reasoning: "Only local paths are accepted.",
  suggestedSanitizer: null,
};
const unjudged: Judgment = {
  outcome: "unjudged",
  reason: "Claude's answer stopped early (max_tokens)",
};

describe("A report follows the official SARIF 2.1.0 schema", () => {
  test("when there is a result of every kind", () => {
    const report = reportOn(finding("high"), cleared, unjudged);

    expect(sarifProblems(report)).toEqual([]);
  });

  test("when there are no candidates, with an empty list of results", () => {
    expect(sarifProblems(reportOn())).toEqual([]);
    expect(resultsFor()).toEqual([]);
  });
});

test("The schema check rejects a report that breaks the format", () => {
  const report = { ...reportOn(cleared), version: "1.0.0" };

  expect(sarifProblems(report)).not.toEqual([]);
});

describe("Each judgment is reported in SARIF's own terms", () => {
  test.each([
    ["critical", "error"],
    ["high", "error"],
    ["medium", "warning"],
    ["low", "note"],
  ] as const)("a %s finding is a failure at level %s", (severity, level) => {
    expect(resultsFor(finding(severity))).toMatchObject([
      {
        kind: "fail",
        level,
        message: { text: "Any site is accepted." },
        properties: { severity },
      },
    ]);
  });

  test("a cleared candidate is a pass with no level", () => {
    expect(resultsFor(cleared)).toMatchObject([
      {
        kind: "pass",
        level: "none",
        message: { text: "Only local paths are accepted." },
      },
    ]);
  });

  test("a cleared candidate carries Claude's suggestion, if there is one", () => {
    const suggestedSanitizer = {
      file: "src/local-path.ts",
      functionName: "localPath",
    };

    expect(resultsFor({ ...cleared, suggestedSanitizer })).toMatchObject([
      { properties: { suggestedSanitizer } },
    ]);
  });

  test("an unjudged candidate is open with no level", () => {
    expect(resultsFor(unjudged)).toMatchObject([
      {
        kind: "open",
        level: "none",
        message: {
          text: "Not judged: Claude's answer stopped early (max_tokens)",
        },
      },
    ]);
  });
});

describe("A verdict from an earlier scan", () => {
  test("is marked as reused, next to the judgment's own properties", () => {
    const report = sarifReport([
      {
        evidence: exampleEvidence(),
        judgment: finding("high"),
        isReused: true,
      },
    ]);

    expect(report.runs[0]?.results?.[0]?.properties).toMatchObject({
      severity: "high",
      verdictReused: true,
    });
    expect(sarifProblems(report)).toEqual([]);
  });

  test("is not marked when Claude was asked in this scan", () => {
    const [result] = resultsFor(finding("high")) ?? [];

    expect(result?.properties).not.toHaveProperty("verdictReused");
  });
});

describe("Each result points to its stored verdict", () => {
  test.each([
    ["a finding", finding("high")],
    ["a cleared candidate", cleared],
    ["an unjudged candidate", unjudged],
  ])(
    "for %s, by the fingerprint of the question Claude was asked",
    (_kind, judgment) => {
      const [result] = resultsFor(judgment) ?? [];

      expect(result?.properties?.questionFingerprint).toBe(
        questionFingerprintOf(buildPrompt(exampleEvidence())),
      );
    },
  );
});

describe("Each result shows where the problem is", () => {
  test("it points at the redirect's destination", () => {
    expect(resultsFor(cleared)?.[0]?.locations).toMatchObject([
      {
        physicalLocation: {
          artifactLocation: { uri: "src/app.ts" },
          region: { startLine: 3, startColumn: 1, endLine: 3, endColumn: 5 },
        },
      },
    ]);
  });

  test("it lists every step of the path in order, with its code", () => {
    const steps =
      resultsFor(cleared)?.[0]?.codeFlows?.[0]?.threadFlows[0]?.locations;

    expect(steps?.map((step) => step.location?.message?.text)).toEqual([
      'context.req.query("next")',
      "next",
    ]);
  });
});

describe("Each result carries a fingerprint", () => {
  test("two results for identical code have different ones", () => {
    const fingerprints = resultsFor(cleared, cleared)?.map(
      (result) => result.partialFingerprints?.["codeOnPath/v1"],
    );

    expect(new Set(fingerprints).size).toBe(2);
    expect(fingerprints).not.toContain(undefined);
  });
});

const ruleOfKind = (report: ReturnType<typeof sarifReport>, id: string) =>
  report.runs[0]?.tool.driver.rules?.find((rule) => rule.id === id);

describe("Each kind of candidate is reported under its own rule", () => {
  test("an XSS finding has rule xss, which links to CWE-79", () => {
    const example = exampleEvidence();
    const xssEvidence = {
      ...example,
      candidate: { ...example.candidate, kind: "xss" as const },
    };

    const report = sarifReport([
      { evidence: xssEvidence, judgment: finding("high"), isReused: false },
    ]);

    expect(sarifProblems(report)).toEqual([]);
    expect(report.runs[0]?.results?.[0]?.ruleId).toBe("xss");
    expect(ruleOfKind(report, "xss")?.helpUri).toBe(
      "https://cwe.mitre.org/data/definitions/79.html",
    );
  });

  test("an open redirect finding has rule open-redirect, which links to CWE-601", () => {
    const report = reportOn(finding("high"));

    expect(report.runs[0]?.results?.[0]?.ruleId).toBe("open-redirect");
    expect(ruleOfKind(report, "open-redirect")?.helpUri).toBe(
      "https://cwe.mitre.org/data/definitions/601.html",
    );
  });
});
