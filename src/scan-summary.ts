import type { SanitizerName } from "./judge/answer.ts";
import type { ScanResult } from "./scan.ts";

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

export function scanSummary(result: ScanResult, directory: string): string {
  const { counts, judged, lapsedApprovals, reportPath } = result;
  const reusedCount = judged.filter(({ isReused }) => isReused).length;
  return [
    `Findings: ${counts.finding}`,
    `Cleared: ${counts.cleared}`,
    `Unjudged: ${counts.unjudged}`,
    `Reused verdicts: ${reusedCount}`,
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
