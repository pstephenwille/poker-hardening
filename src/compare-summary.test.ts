import { describe, expect, test } from "vitest";
import { comparisonSummary } from "./compare-summary.ts";
import type { ComparedRedirect } from "./reference/compare-with-codeql.ts";

const redirect = (
  line: number,
  scanner: ComparedRedirect["scanner"],
  codeql: ComparedRedirect["codeql"],
  whoReports: ComparedRedirect["whoReports"],
): ComparedRedirect => ({
  file: "src/app.ts",
  line,
  scanner,
  codeql,
  whoReports,
});

describe("What a comparison prints", () => {
  test("is a row per redirect, the totals, and where the reports are", () => {
    const output = comparisonSummary(
      [
        redirect(16, "finding", "reported", "both"),
        redirect(21, "finding", "not reported", "scanner"),
        redirect(25, "cleared", "not reported", "neither"),
        redirect(30, "no candidate", "reported", "codeql"),
      ],
      { scanner: "runs/one/report.sarif", codeql: "runs/one/codeql.sarif" },
    );

    expect(output).toBe(
      [
        "Redirect        Scanner        CodeQL         Reported by",
        "src/app.ts:16   finding        reported       both",
        "src/app.ts:21   finding        not reported   only the scanner",
        "src/app.ts:25   cleared        not reported   neither",
        "src/app.ts:30   no candidate   reported       only CodeQL",
        "",
        "Both: 1, only the scanner: 1, only CodeQL: 1, neither: 1",
        "Scanner report: runs/one/report.sarif",
        "CodeQL report: runs/one/codeql.sarif",
      ].join("\n"),
    );
  });

  test("says so when no redirect was found by either", () => {
    expect(
      comparisonSummary([], {
        scanner: "runs/one/report.sarif",
        codeql: "runs/one/codeql.sarif",
      }),
    ).toMatch(/^Neither analyzer found a redirect that depends on input\.\n/);
  });
});
