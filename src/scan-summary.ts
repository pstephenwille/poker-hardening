import type { PreviousScan, RecordedResult } from "./database/scans.ts";
import type { SanitizerName } from "./judge/answer.ts";
import type { ScanResult } from "./scan.ts";
import type { ScanChanges } from "./scan-changes.ts";

function suggestedSanitizers({ judged }: ScanResult): SanitizerName[] {
  const suggestions = judged.flatMap(({ judgment }) =>
    judgment.outcome === "cleared" && judgment.suggestedSanitizer
      ? [judgment.suggestedSanitizer]
      : [],
  );
  const byLocation = new Map(
    suggestions.map((suggestion) => [
      `${suggestion.file} ${suggestion.functionName}`,
      suggestion,
    ]),
  );
  return [...byLocation.values()];
}

const SHORT_SHA_LENGTH = 7;

function describePreviousScan({ startedAt, commitSha }: PreviousScan): string {
  const time = `${startedAt.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  return commitSha
    ? `${time}, at ${commitSha.slice(0, SHORT_SHA_LENGTH)}`
    : time;
}

const whereFound = ({ file, line, severity }: RecordedResult) =>
  `${file}:${line} (${severity})`;

function changesLines(changes: ScanChanges | null): string[] {
  if (!changes) {
    return ["No earlier scan of this codebase to compare with."];
  }
  const { previousScan, newFindings, goneFindings } = changes;
  const heading = `Since the previous scan (${describePreviousScan(previousScan)}):`;
  if (newFindings.length === 0 && goneFindings.length === 0) {
    return [`${heading} no findings are new or gone`];
  }
  return [
    heading,
    ...newFindings.map((finding) => `  New finding: ${whereFound(finding)}`),
    ...goneFindings.map((finding) => `  Finding gone: ${whereFound(finding)}`),
  ];
}

export function scanSummary(result: ScanResult, directory: string): string {
  const { changes, counts, judged, lapsedApprovals, reportPath } = result;
  const reusedCount = judged.filter(({ isReused }) => isReused).length;
  return [
    `Findings: ${counts.finding}`,
    `Cleared: ${counts.cleared}`,
    `Unjudged: ${counts.unjudged}`,
    `Reused verdicts: ${reusedCount}`,
    ...changesLines(changes),
    `Report: ${reportPath}`,
    ...lapsedApprovals.map(
      ({ file, functionName }) =>
        `The approval of ${functionName} in ${file} no longer applies, because its code changed or is gone.`,
    ),
    ...suggestedSanitizers(result).map(
      ({ file, functionName }) =>
        `Claude suggests trusting ${functionName}. To read its code and decide, run:\n  pnpm approve-sanitizer ${directory} ${file} ${functionName}`,
    ),
  ].join("\n");
}
