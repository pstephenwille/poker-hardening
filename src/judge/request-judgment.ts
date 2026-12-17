import Anthropic from "@anthropic-ai/sdk";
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
  | { outcome: "cleared"; reasoning: string }
  | { outcome: "unjudged"; reason: string };

function answerText(message: Anthropic.Message): string {
  return message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

function parsedJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

/** Only a complete answer in the agreed form counts, so a gap is never read as "safe". */
function judgmentFrom(message: Anthropic.Message): Judgment {
  if (message.stop_reason === "refusal") {
    const category = message.stop_details?.category ?? "not given";
    return {
      outcome: "unjudged",
      reason: `Claude declined to judge it (category: ${category})`,
    };
  }
  if (message.stop_reason !== "end_turn") {
    return {
      outcome: "unjudged",
      reason: `Claude's answer stopped early (${message.stop_reason})`,
    };
  }
  const answer = Answer.safeParse(parsedJson(answerText(message)));
  if (!answer.success) {
    return {
      outcome: "unjudged",
      reason: "Claude's answer did not have the expected form",
    };
  }
  const { reasoning, severity } = answer.data;
  return severity === "none"
    ? { outcome: "cleared", reasoning }
    : { outcome: "finding", severity, reasoning };
}

/** The SDK reports missing credentials before it sends anything, so not as an API error. */
function isCredentialProblem(error: unknown): error is Error {
  const wasNeverSent =
    error instanceof Anthropic.AnthropicError &&
    !(error instanceof Anthropic.APIError);
  return wasNeverSent || error instanceof Anthropic.AuthenticationError;
}

function explainedError(error: unknown): unknown {
  return isCredentialProblem(error)
    ? new Error(
        `Claude needs valid credentials. Set ANTHROPIC_API_KEY, or sign in with "ant auth login". (${error.message})`,
        { cause: error },
      )
    : error;
}

export async function requestJudgment(
  evidence: Evidence,
  client: Anthropic,
): Promise<Judgment> {
  const { instructions, question } = buildPrompt(evidence);
  try {
    const message = await client.messages.create({
      model: JUDGE_MODEL,
      max_tokens: MAX_ANSWER_TOKENS,
      system: instructions,
      messages: [{ role: "user", content: question }],
      output_config: { effort: "high", format: zodOutputFormat(Answer) },
    });
    return judgmentFrom(message);
  } catch (error) {
    throw explainedError(error);
  }
}
