import type pg from "pg";
import { describe, expect, test } from "vitest";
import { findStoredAnswer, storeAnswer } from "../database/verdicts.ts";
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
import type { Evidence } from "./evidence.ts";
import { judgeCandidate } from "./judge-candidate.ts";
import { buildPrompt } from "./prompt.ts";

const evidence = exampleEvidence();
const questionFingerprint = questionFingerprintOf(buildPrompt(evidence));

async function judgeAfter(response: ClaudeResponse, database: pg.Pool) {
  const { judgment } = await judgeCandidate(
    evidence,
    claudeThatAnswers(response).askClaude,
    database,
  );
  return judgment;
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

describe("When the same question was answered before", () => {
  test("the stored answer is reused, and Claude isn't asked", async () => {
    const database = await testDatabase();
    await judgeAfter(JUDGED_A_FINDING, database);
    const { askClaude, prompts } = claudeThatAnswers(DECLINED);

    const reused = await judgeCandidate(evidence, askClaude, database);

    expect(prompts).toEqual([]);
    expect(reused).toEqual({
      judgment: {
        outcome: "finding",
        severity: "medium",
        reasoning: "Any site is accepted.",
      },
      isReused: true,
    });
  });

  test("a stored suggestion goes through the same check as a new one", async () => {
    const database = await testDatabase();
    const elsewhere = { file: "src/other.ts", functionName: "leave" };
    await storeAnswer(database, {
      questionFingerprint,
      judgeModel: "claude-opus-5-5",
      answer: { reasoning: "Safe.", severity: "none", sanitizer: elsewhere },
    });

    const { judgment } = await judgeCandidate(
      evidence,
      claudeThatAnswers(DECLINED).askClaude,
      database,
    );

    expect(judgment).toEqual({
      outcome: "cleared",
      reasoning: "Safe.",
      suggestedSanitizer: null,
    });
  });

  test("a stored answer that no longer has the expected form is replaced", async () => {
    const database = await testDatabase();
    await database.query(
      "insert into verdicts (question_fingerprint, judge_model, answer) values ($1, $2, $3)",
      [questionFingerprint, "claude-opus-5-5", { verdict: "fine" }],
    );
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);

    const { isReused } = await judgeCandidate(evidence, askClaude, database);

    expect(isReused).toBe(false);
    expect(prompts).toHaveLength(1);
    expect(await findStoredAnswer(database, questionFingerprint)).toEqual(
      JUDGED_A_FINDING.answer,
    );
  });
});

describe("When the code shown for a candidate has changed since it was judged", () => {
  test("Claude is asked again", async () => {
    const database = await testDatabase();
    await judgeAfter(JUDGED_A_FINDING, database);
    const edited: Evidence = {
      ...evidence,
      excerpts: evidence.excerpts.map((excerpt) => ({
        ...excerpt,
        code: excerpt.code.replace("leave", "depart"),
      })),
    };
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);

    const { isReused } = await judgeCandidate(edited, askClaude, database);

    expect(isReused).toBe(false);
    expect(prompts).toHaveLength(1);
  });
});

describe("When a candidate was unjudged before", () => {
  test("Claude is asked again", async () => {
    const database = await testDatabase();
    await judgeAfter(DECLINED, database);
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);

    const { judgment } = await judgeCandidate(evidence, askClaude, database);

    expect(prompts).toHaveLength(1);
    expect(judgment.outcome).toBe("finding");
  });
});
