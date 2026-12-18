import type { ComparedSink } from "./reference/compare-with-codeql.ts";

type WhoReports = ComparedSink["whoReports"];

export interface ReportPaths {
  scanner: string;
  codeql: string;
}

const COLUMN_GAP = 3;

const LABEL_OF_WHO_REPORTS: Record<WhoReports, string> = {
  both: "both",
  scanner: "only the scanner",
  codeql: "only CodeQL",
  neither: "neither",
};

const HEADINGS = ["Sink", "Kind", "Scanner", "CodeQL", "Reported by"];

function rowsOf(comparison: ComparedSink[]): string[][] {
  return comparison.map(({ file, line, kind, scanner, codeql, whoReports }) => [
    `${file}:${line}`,
    kind,
    scanner,
    codeql,
    LABEL_OF_WHO_REPORTS[whoReports],
  ]);
}

function alignedTable(rows: string[][]): string[] {
  const widths = HEADINGS.map(
    (heading, column) =>
      Math.max(heading.length, ...rows.map((row) => row[column]?.length ?? 0)) +
      COLUMN_GAP,
  );
  return [HEADINGS, ...rows].map((row) =>
    row
      .map((cell, column) =>
        column === row.length - 1 ? cell : cell.padEnd(widths[column] ?? 0),
      )
      .join(""),
  );
}

function totals(comparison: ComparedSink[]): string {
  const countOf = (whoReports: WhoReports) =>
    comparison.filter((sink) => sink.whoReports === whoReports).length;
  return [
    `Both: ${countOf("both")}`,
    `only the scanner: ${countOf("scanner")}`,
    `only CodeQL: ${countOf("codeql")}`,
    `neither: ${countOf("neither")}`,
  ].join(", ");
}

export function comparisonSummary(
  comparison: ComparedSink[],
  reports: ReportPaths,
): string {
  const reportLines = [
    `Scanner report: ${reports.scanner}`,
    `CodeQL report: ${reports.codeql}`,
  ];
  if (comparison.length === 0) {
    return [
      "Neither analyzer found a sink that depends on input.",
      ...reportLines,
    ].join("\n");
  }
  return [
    ...alignedTable(rowsOf(comparison)),
    "",
    totals(comparison),
    ...reportLines,
  ].join("\n");
}
