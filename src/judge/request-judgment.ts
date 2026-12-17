import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import * as zod from "zod";
import type { Evidence } from "./evidence.ts";
import { buildPrompt } from "./prompt.ts";

export const JUDGE_MODEL = "claude-opus-5-5";
const MAX_ANSWER_TOKENS = 16_000;

/** The reasoning comes first so that the severity is written with it in view. */
const Answer = zod.strictObject({
  reasoning: zod.string(),
  severity: zod.enum(["none", "low", "medium", "high", "critical"]),
});

export type Severity = "low" | "medium" | "high" | "critical";

export type Judgment =
  | { outcome: "finding"; severity: Severity; reasoning: string }
  | { outcome: "cleared"; reasoning: string };

function answerText(message: Anthropic.Message): string {
  return message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

export async function requestJudgment(
  evidence: Evidence,
  client: Anthropic,
): Promise<Judgment> {
  const { instructions, question } = buildPrompt(evidence);
  const message = await client.messages.create({
    model: JUDGE_MODEL,
    max_tokens: MAX_ANSWER_TOKENS,
    system: instructions,
    messages: [{ role: "user", content: question }],
    output_config: { effort: "high", format: zodOutputFormat(Answer) },
  });
  const { reasoning, severity } = Answer.parse(JSON.parse(answerText(message)));
  return severity === "none"
    ? { outcome: "cleared", reasoning }
    : { outcome: "finding", severity, reasoning };
}
