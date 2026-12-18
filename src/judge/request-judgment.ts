import { Answer, type SanitizerName } from "./answer.ts";
import {
  type AskClaude,
  type ClaudeResponse,
  JUDGE_MODEL,
} from "./ask-claude-code.ts";
import type { Evidence } from "./evidence.ts";
import { buildPrompt } from "./prompt.ts";

const GAVE_UP_ON_FORMAT = "error_max_structured_output_retries";

export type Severity = "low" | "medium" | "high" | "critical";

export type Judgment =
  | { outcome: "finding"; severity: Severity; reasoning: string }
  | {
      outcome: "cleared";
      reasoning: string;
      suggestedSanitizer: SanitizerName | null;
    }
  | { outcome: "unjudged"; reason: string };

const unjudged = (reason: string): Judgment => ({
  outcome: "unjudged",
  reason,
});

function isInShownCode(
  { file, functionName }: SanitizerName,
  { excerpts }: Evidence,
): boolean {
  return excerpts.some(
    (excerpt) =>
      excerpt.file === file &&
      excerpt.code.split(/[^\w$]+/).includes(functionName),
  );
}

export interface JudgmentWithAnswer {
  judgment: Judgment;
  answer: Answer | null;
}

const unjudgedBecause = (reason: string): JudgmentWithAnswer => ({
  judgment: unjudged(reason),
  answer: null,
});

export function judgmentFromAnswer(
  answer: Answer,
  evidence: Evidence,
): Judgment {
  const { reasoning, severity, sanitizer } = answer;
  if (severity !== "none") {
    return { outcome: "finding", severity, reasoning };
  }
  const suggestedSanitizer =
    sanitizer && isInShownCode(sanitizer, evidence) ? sanitizer : null;
  return { outcome: "cleared", reasoning, suggestedSanitizer };
}

/** Only a complete answer in the agreed form counts, so a gap is never read as "safe". */
function checkedResponse(
  response: ClaudeResponse,
  evidence: Evidence,
): JudgmentWithAnswer {
  if (response.stopReason === "refusal") {
    return unjudgedBecause("Claude declined to judge it");
  }
  if (response.stopReason === "max_tokens") {
    return unjudgedBecause("Claude's answer was cut off");
  }
  if (response.isError && response.subtype !== GAVE_UP_ON_FORMAT) {
    throw new Error(
      `Claude Code could not judge a candidate: ${response.message}`,
    );
  }
  if (response.models.some((model) => model !== JUDGE_MODEL)) {
    return unjudgedBecause(
      `Another model took part: ${response.models.join(", ")}`,
    );
  }
  const parsed = Answer.safeParse(response.answer);
  if (!parsed.success) {
    return unjudgedBecause("Claude's answer did not have the expected form");
  }
  return {
    judgment: judgmentFromAnswer(parsed.data, evidence),
    answer: parsed.data,
  };
}

export async function requestJudgment(
  evidence: Evidence,
  askClaude: AskClaude,
): Promise<JudgmentWithAnswer> {
  return checkedResponse(await askClaude(buildPrompt(evidence)), evidence);
}
