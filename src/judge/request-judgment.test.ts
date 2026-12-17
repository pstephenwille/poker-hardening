import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, test } from "vitest";
import { claudeThatAnswers } from "../testing/claude-stand-in.ts";
import { exampleEvidence } from "../testing/example-evidence.ts";
import { buildPrompt } from "./prompt.ts";
import { requestJudgment } from "./request-judgment.ts";

const evidence = exampleEvidence();

describe("When Claude judges a candidate", () => {
  test("a severity means it is a vulnerability", async () => {
    const { client } = claudeThatAnswers({
      text: '{"reasoning":"Any site is accepted.","severity":"medium"}',
    });

    expect(await requestJudgment(evidence, client)).toEqual({
      outcome: "finding",
      severity: "medium",
      reasoning: "Any site is accepted.",
    });
  });

  test('a severity of "none" means it is cleared', async () => {
    const { client } = claudeThatAnswers({
      text: '{"reasoning":"Only local paths are accepted.","severity":"none"}',
    });

    expect(await requestJudgment(evidence, client)).toEqual({
      outcome: "cleared",
      reasoning: "Only local paths are accepted.",
    });
  });

  test("it is asked about that candidate's path and code, with high effort", async () => {
    const { client, requests } = claudeThatAnswers({
      text: '{"reasoning":"","severity":"none"}',
    });

    await requestJudgment(evidence, client);

    const { instructions, question } = buildPrompt(evidence);
    expect(requests).toMatchObject([
      {
        model: "claude-opus-5-5",
        system: instructions,
        messages: [{ content: question }],
        output_config: { effort: "high" },
      },
    ]);
  });
});

describe("When Claude gives no usable answer, the candidate is unjudged", () => {
  test("because Claude declined it", async () => {
    const { client } = claudeThatAnswers({
      stop_reason: "refusal",
      stop_details: { type: "refusal", category: "cyber" },
    });

    expect(await requestJudgment(evidence, client)).toEqual({
      outcome: "unjudged",
      reason: "Claude declined to judge it (category: cyber)",
    });
  });

  test("because Claude declined it without giving a category", async () => {
    const { client } = claudeThatAnswers({ stop_reason: "refusal" });

    expect(await requestJudgment(evidence, client)).toEqual({
      outcome: "unjudged",
      reason: "Claude declined to judge it (category: not given)",
    });
  });

  test("because the answer was cut off, even if it looks complete", async () => {
    const { client } = claudeThatAnswers({
      stop_reason: "max_tokens",
      text: '{"reasoning":"Only local paths are accepted.","severity":"none"}',
    });

    expect(await requestJudgment(evidence, client)).toEqual({
      outcome: "unjudged",
      reason: "Claude's answer stopped early (max_tokens)",
    });
  });

  test.each([
    ["is not JSON", "It looks fine to me."],
    ["has an unknown severity", '{"reasoning":"","severity":"unsure"}'],
    ["is empty", ""],
  ])("because the answer %s", async (_problem, text) => {
    const { client } = claudeThatAnswers({ text });

    expect(await requestJudgment(evidence, client)).toEqual({
      outcome: "unjudged",
      reason: "Claude's answer did not have the expected form",
    });
  });
});

describe("When Claude cannot be reached, the scan stops", () => {
  const HOW_TO_PROVIDE_CREDENTIALS = /Set ANTHROPIC_API_KEY/;

  test("saying how to provide credentials when they are rejected", async () => {
    const { client } = claudeThatAnswers({ status: 401 });

    await expect(requestJudgment(evidence, client)).rejects.toThrow(
      HOW_TO_PROVIDE_CREDENTIALS,
    );
  });

  test("saying how to provide credentials when there are none", async () => {
    const client = new Anthropic({ apiKey: null, authToken: null });

    await expect(requestJudgment(evidence, client)).rejects.toThrow(
      HOW_TO_PROVIDE_CREDENTIALS,
    );
  });

  test("passing on the service's error when it is overloaded", async () => {
    const { client } = claudeThatAnswers({ status: 529 });

    await expect(requestJudgment(evidence, client)).rejects.toThrow("529");
  });
});
