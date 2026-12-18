import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Log } from "sarif";
import {
  type ComparedRedirect,
  compareWithCodeql,
} from "./reference/compare-with-codeql.ts";
import { readDownloadedReport } from "./reference/downloaded-report.ts";
import { checkCodeqlInstalled, runCodeql } from "./reference/run-codeql.ts";
import { type ScanRequest, type ScanResult, scan } from "./scan.ts";

export interface CompareRequest extends ScanRequest {
  codeqlCommand?: string;
  /** A report from poker-hardening's CodeQL workflow, used instead of running CodeQL. */
  codeqlReport?: string | undefined;
}

export interface CompareResult {
  scanResult: ScanResult;
  codeqlReportPath: string;
  comparison: ComparedRedirect[];
  comparisonPath: string;
}

/** CodeQL, or the downloaded report, is checked first, so that a comparison that can't finish never asks Claude anything. */
export async function compare({
  codeqlCommand = "codeql",
  codeqlReport,
  ...scanRequest
}: CompareRequest): Promise<CompareResult> {
  const downloadedReport = codeqlReport
    ? readDownloadedReport(codeqlReport, scanRequest.directory)
    : null;
  if (!downloadedReport) {
    checkCodeqlInstalled(codeqlCommand);
  }
  const scanResult = await scan(scanRequest);
  const codeqlReportPath = join(scanResult.folder, "codeql.sarif");
  if (codeqlReport) {
    copyFileSync(codeqlReport, codeqlReportPath);
  } else {
    runCodeql(scanRequest.directory, scanResult.folder, codeqlCommand);
  }
  const report: Log =
    downloadedReport ?? JSON.parse(readFileSync(codeqlReportPath, "utf8"));
  const comparison = compareWithCodeql(scanResult.judged, report);
  const comparisonPath = join(scanResult.folder, "comparison.json");
  writeFileSync(comparisonPath, `${JSON.stringify(comparison, null, 2)}\n`);
  return { scanResult, codeqlReportPath, comparison, comparisonPath };
}
