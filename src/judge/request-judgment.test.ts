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
