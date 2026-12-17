import { describe, expect, test } from "vitest";
import type { Evidence } from "../judge/evidence.ts";
import { exampleEvidence } from "../testing/example-evidence.ts";
import { createFingerprinter } from "./fingerprints.ts";

const fingerprintsOf = (evidences: Evidence[]) =>
  evidences.map(createFingerprinter());

const [original] = fingerprintsOf([exampleEvidence()]);

function movedDown(evidence: Evidence, lines: number): Evidence {
  return {
    ...evidence,
    steps: evidence.steps.map(({ place, text }) => ({
      text,
      place: {
        ...place,
        id: `${place.id} moved`,
        startLine: place.startLine + lines,
        endLine: place.endLine + lines,
      },
    })),
    excerpts: evidence.excerpts.map((excerpt) => ({
      ...excerpt,
      startLine: excerpt.startLine + lines,
    })),
  };
}

function withEditedCode(evidence: Evidence): Evidence {
  return {
    ...evidence,
    excerpts: evidence.excerpts.map((excerpt) => ({
      ...excerpt,
      code: excerpt.code.replace("return", "return await"),
    })),
  };
}

describe("A candidate keeps its fingerprint from one scan to the next", () => {
  test("when nothing changed", () => {
    expect(fingerprintsOf([exampleEvidence()])).toEqual([original]);
  });

  test("when lines added above moved its code down", () => {
    expect(fingerprintsOf([movedDown(exampleEvidence(), 5)])).toEqual([
      original,
    ]);
  });
});

describe("A candidate gets a new fingerprint", () => {
  test("when code it passes through was edited", () => {
    expect(fingerprintsOf([withEditedCode(exampleEvidence())])).not.toEqual([
      original,
    ]);
  });
});

describe("Two candidates with identical code in one scan", () => {
  test("get different fingerprints, and the first keeps the plain one", () => {
    const [first, second] = fingerprintsOf([
      exampleEvidence(),
      movedDown(exampleEvidence(), 10),
    ]);

    expect(first).toBe(original);
    expect(second).not.toBe(first);
  });
});
