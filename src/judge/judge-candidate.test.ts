import type pg from "pg";
import { describe, expect, test } from "vitest";
import { findStoredAnswer } from "../database/verdicts.ts";
import {
  claudeThatAnswers,
  DECLINED,
  JUDGED_A_FINDING,
  NOT_SIGNED_IN,
} from "../testing/claude-stand-in.ts";
import { exampleEvidence } from "../testing/example-evidence.ts";
import { testDatabase } from "../testing/test-database.ts";
import {
  type ClaudeResponse,
  questionFingerprintOf,
} from "./ask-claude-code.ts";
import { judgeCandidate } from "./judge-candidate.ts";
import { buildPrompt } from "./prompt.ts";

const evidence = exampleEvidence();
const questionFingerprint = questionFingerprintOf(buildPrompt(evidence));

async function judgeAfter(response: ClaudeResponse, database: pg.Pool) {
  return judgeCandidate(
    evidence,
    claudeThatAnswers(response).askClaude,
    database,
  );
}

describe("When Claude's answer passes the checks", () => {
  test("a finding is stored under the fingerprint of the question", async () => {
    const database = await testDatabase();

    await judgeAfter(JUDGED_A_FINDING, database);

    expect(await findStoredAnswer(database, questionFingerprint)).toEqual(
      JUDGED_A_FINDING.answer,
    );
  });

  test("a cleared candidate is stored too", async () => {
    const database = await testDatabase();
    const answer = {
      reasoning: "Only paths.",
      severity: "none",
      sanitizer: null,
    };

    await judgeAfter({ ...JUDGED_A_FINDING, answer }, database);

    expect(await findStoredAnswer(database, questionFingerprint)).toEqual(
      answer,
    );
  });

  test("the judgment is the same as without storing", async () => {
    const database = await testDatabase();

    expect(await judgeAfter(JUDGED_A_FINDING, database)).toEqual({
      outcome: "finding",
      severity: "medium",
      reasoning: "Any site is accepted.",
    });
  });
});

describe("When Claude gives no usable answer, nothing is stored", () => {
  test.each([
    ["Claude declined", DECLINED],
    [
      "the answer was cut off",
      { ...JUDGED_A_FINDING, stopReason: "max_tokens" },
    ],
    [
      "the answer had the wrong form",
      { ...JUDGED_A_FINDING, answer: { severity: "unsure" } },
    ],
    [
      "another model took part",
      { ...JUDGED_A_FINDING, models: ["claude-opus-5-5", "claude-opus-4-8"] },
    ],
  ])("because %s", async (_problem, response) => {
    const database = await testDatabase();

    const judgment = await judgeAfter(response, database);

    expect(judgment.outcome).toBe("unjudged");
    expect(
      await findStoredAnswer(database, questionFingerprint),
    ).toBeUndefined();
  });

  test("because Claude couldn't be reached", async () => {
    const database = await testDatabase();

    await expect(judgeAfter(NOT_SIGNED_IN, database)).rejects.toThrow();
    expect(
      await findStoredAnswer(database, questionFingerprint),
    ).toBeUndefined();
  });
});
