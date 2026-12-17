import { describe, expect, test } from "vitest";
import {
  claudeThatAnswers,
  DECLINED,
  JUDGED_A_FINDING,
  NOT_SIGNED_IN,
} from "../testing/claude-stand-in.ts";
import { exampleEvidence } from "../testing/example-evidence.ts";
import type { ClaudeResponse } from "./ask-claude-code.ts";
import { buildPrompt } from "./prompt.ts";
import { requestJudgment } from "./request-judgment.ts";

const evidence = exampleEvidence();

const judgmentAfter = (response: ClaudeResponse) =>
  requestJudgment(evidence, claudeThatAnswers(response).askClaude);

describe("When Claude judges a candidate", () => {
  test("a severity means it is a vulnerability", async () => {
    expect(await judgmentAfter(JUDGED_A_FINDING)).toEqual({
      outcome: "finding",
      severity: "medium",
      reasoning: "Any site is accepted.",
    });
  });

  test('a severity of "none" means it is cleared', async () => {
    const answer = {
      reasoning: "Only local paths are accepted.",
      severity: "none",
    };

    expect(await judgmentAfter({ ...JUDGED_A_FINDING, answer })).toEqual({
      outcome: "cleared",
      reasoning: "Only local paths are accepted.",
    });
  });

  test("it is asked about that candidate's path and code", async () => {
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);

    await requestJudgment(evidence, askClaude);

    expect(prompts).toEqual([buildPrompt(evidence)]);
  });
});

describe("When Claude gives no usable answer, the candidate is unjudged", () => {
  test("because Claude declined it", async () => {
    expect(await judgmentAfter(DECLINED)).toEqual({
      outcome: "unjudged",
      reason: "Claude declined to judge it",
    });
  });

  test("because Claude declined it, even if that is reported as an error", async () => {
    expect(await judgmentAfter({ ...DECLINED, isError: true })).toEqual({
      outcome: "unjudged",
      reason: "Claude declined to judge it",
    });
  });

  test("because the answer was cut off, even if it looks complete", async () => {
    const response = { ...JUDGED_A_FINDING, stopReason: "max_tokens" };

    expect(await judgmentAfter(response)).toEqual({
      outcome: "unjudged",
      reason: "Claude's answer was cut off",
    });
  });

  test("because Claude Code gave up on getting the right format", async () => {
    const response = {
      ...JUDGED_A_FINDING,
      isError: true,
      subtype: "error_max_structured_output_retries",
      answer: undefined,
    };

    expect(await judgmentAfter(response)).toEqual({
      outcome: "unjudged",
      reason: "Claude's answer did not have the expected form",
    });
  });

  test.each([
    ["is missing", undefined],
    ["has an unknown severity", { reasoning: "", severity: "unsure" }],
  ])("because the answer %s", async (_problem, answer) => {
    expect(await judgmentAfter({ ...JUDGED_A_FINDING, answer })).toEqual({
      outcome: "unjudged",
      reason: "Claude's answer did not have the expected form",
    });
  });

  test("because a different model answered", async () => {
    const response = {
      ...JUDGED_A_FINDING,
      models: ["claude-opus-5-5", "claude-opus-4-8"],
    };

    expect(await judgmentAfter(response)).toEqual({
      outcome: "unjudged",
      reason: "Another model took part: claude-opus-5-5, claude-opus-4-8",
    });
  });
});

describe("When Claude cannot be reached, the scan stops", () => {
  test("with Claude Code's own message, such as a missing sign-in", async () => {
    await expect(judgmentAfter(NOT_SIGNED_IN)).rejects.toThrow(
      "Claude Code could not judge a candidate: Not logged in",
    );
  });
});
