import type { PreviousScan, RecordedResult } from "./database/scans.ts";

export interface ScanChanges {
  previousScan: PreviousScan;
  newFindings: RecordedResult[];
  goneFindings: RecordedResult[];
}

const fingerprintsOf = (results: RecordedResult[]) =>
  new Set(results.map(({ fingerprint }) => fingerprint));

/**
 * Findings are matched by fingerprint. A finding whose code changed is no longer the same
 * candidate, so it counts as one gone and one new.
 */
export function changesSince(
  previousScan: PreviousScan,
  results: RecordedResult[],
): ScanChanges {
  const findings = results.filter(({ outcome }) => outcome === "finding");
  const previous = fingerprintsOf(previousScan.findings);
  const current = fingerprintsOf(findings);
  return {
    previousScan,
    newFindings: findings.filter(
      ({ fingerprint }) => !previous.has(fingerprint),
    ),
    goneFindings: previousScan.findings.filter(
      ({ fingerprint }) => !current.has(fingerprint),
    ),
  };
}
