import { createHash } from "node:crypto";
import type { Evidence } from "../judge/evidence.ts";

function hashOfCode({ candidate, steps, excerpts }: Evidence): string {
  const codeWithoutLineNumbers = JSON.stringify([
    candidate.kind,
    steps.map(({ place, text }) => [place.file, text]),
    excerpts.map(({ file, code }) => [file, code]),
  ]);
  return createHash("sha256").update(codeWithoutLineNumbers).digest("hex");
}

/**
 * A fingerprint recognizes the same candidate in a later scan, so line numbers are left
 * out. Identical candidates in one scan are told apart by their order.
 */
export function createFingerprinter(): (evidence: Evidence) => string {
  const timesSeen = new Map<string, number>();
  return (evidence) => {
    const hash = hashOfCode(evidence);
    const occurrence = (timesSeen.get(hash) ?? 0) + 1;
    timesSeen.set(hash, occurrence);
    return occurrence === 1 ? hash : `${hash}:${occurrence}`;
  };
}
