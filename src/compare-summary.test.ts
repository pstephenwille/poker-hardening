import { describe, expect, test } from "vitest";
import { comparisonSummary } from "./compare-summary.ts";
import type { ComparedSink } from "./reference/compare-with-codeql.ts";

const sink = (
  line: number,
  kind: ComparedSink["kind"],
  scanner: ComparedSink["scanner"],
  codeql: ComparedSink["codeql"],
  whoReports: ComparedSink["whoReports"],
): ComparedSink => ({
  file: "src/app.ts",
  line,
  kind,
  scanner,
  codeql,
  whoReports,
});

describe("What a comparison prints", () => {
  test("is a row per sink and kind, the totals, and where the reports are", () => {
    const output = comparisonSummary(
      [
        sink(16, "open-redirect", "finding", "reported", "both"),
        sink(16, "xss", "finding", "not reported", "scanner"),
        sink(25, "xss", "cleared", "not reported", "neither"),
        sink(30, "open-redirect", "no candidate", "reported", "codeql"),
      ],
      { scanner: "runs/one/report.sarif", codeql: "runs/one/codeql.sarif" },
    );

    expect(output).toBe(
      [
        "Sink            Kind            Scanner        CodeQL         Reported by",
        "src/app.ts:16   open-redirect   finding        reported       both",
        "src/app.ts:16   xss             finding        not reported   only the scanner",
        "src/app.ts:25   xss             cleared        not reported   neither",
        "src/app.ts:30   open-redirect   no candidate   reported       only CodeQL",
        "",
        "Both: 1, only the scanner: 1, only CodeQL: 1, neither: 1",
        "Scanner report: runs/one/report.sarif",
        "CodeQL report: runs/one/codeql.sarif",
      ].join("\n"),
    );
  });

  test("says so when neither found a sink", () => {
    expect(
      comparisonSummary([], {
        scanner: "runs/one/report.sarif",
        codeql: "runs/one/codeql.sarif",
      }),
    ).toMatch(/^Neither analyzer found a sink that depends on input\.\n/);
  });
});
