import { describe, expect, test } from "vitest";
import { exampleEvidence } from "../testing/example-evidence.ts";
import { questionFingerprintOf } from "./ask-claude-code.ts";
import type { Evidence } from "./evidence.ts";
import { buildPrompt } from "./prompt.ts";

function movedDown(evidence: Evidence, lines: number): Evidence {
  return {
    ...evidence,
    excerpts: evidence.excerpts.map((excerpt) => ({
      ...excerpt,
      startLine: excerpt.startLine + lines,
    })),
  };
}

function withCode(evidence: Evidence, code: string): Evidence {
  return {
    ...evidence,
    excerpts: evidence.excerpts.map((excerpt) => ({ ...excerpt, code })),
  };
}

const original = questionFingerprintOf(buildPrompt(exampleEvidence()));

describe("The fingerprint of a question for the judge", () => {
  test("is the same for the same evidence", () => {
    expect(questionFingerprintOf(buildPrompt(exampleEvidence()))).toBe(
      original,
    );
  });

  test("changes when the code shown changes", () => {
    const edited = withCode(exampleEvidence(), "function leave() {}");

    expect(questionFingerprintOf(buildPrompt(edited))).not.toBe(original);
  });

  test("changes when the code moves to other lines", () => {
    const moved = movedDown(exampleEvidence(), 1);

    expect(questionFingerprintOf(buildPrompt(moved))).not.toBe(original);
  });

  test("changes when the instructions change", () => {
    const prompt = buildPrompt(exampleEvidence());
    const reworded = { ...prompt, instructions: `${prompt.instructions}.` };

    expect(questionFingerprintOf(reworded)).not.toBe(original);
  });

  test("changes for another model", () => {
    const prompt = buildPrompt(exampleEvidence());

    expect(questionFingerprintOf(prompt, "claude-sonnet-5-5")).not.toBe(
      original,
    );
  });
});

/** Stored verdicts are found by this fingerprint, so changing the open redirect question would make the judge ask again. */
const OPEN_REDIRECT_FINGERPRINT_BEFORE_XSS =
  "ca006765cc7240f5769c35b93e46f0e1d8401b12c3b489468965843021239bb1";

describe("The fingerprint of an open redirect question, after XSS was added", () => {
  test("is the same as before, so stored verdicts are still reused", () => {
    expect(original).toBe(OPEN_REDIRECT_FINGERPRINT_BEFORE_XSS);
  });
});
