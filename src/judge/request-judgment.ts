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

/** Only a complete answer in the agreed form counts, so a gap is never read as "safe". */
function judgmentFrom(response: ClaudeResponse, evidence: Evidence): Judgment {
  if (response.stopReason === "refusal") {
    return unjudged("Claude declined to judge it");
  }
  if (response.stopReason === "max_tokens") {
    return unjudged("Claude's answer was cut off");
  }
  if (response.isError && response.subtype !== GAVE_UP_ON_FORMAT) {
    throw new Error(
      `Claude Code could not judge a candidate: ${response.message}`,
    );
  }
  if (response.models.some((model) => model !== JUDGE_MODEL)) {
    return unjudged(`Another model took part: ${response.models.join(", ")}`);
  }
  const answer = Answer.safeParse(response.answer);
  if (!answer.success) {
    return unjudged("Claude's answer did not have the expected form");
  }
  const { reasoning, severity, sanitizer } = answer.data;
  if (severity !== "none") {
    return { outcome: "finding", severity, reasoning };
  }
  const suggestedSanitizer =
    sanitizer && isInShownCode(sanitizer, evidence) ? sanitizer : null;
  return { outcome: "cleared", reasoning, suggestedSanitizer };
}

export async function requestJudgment(
  evidence: Evidence,
  askClaude: AskClaude,
): Promise<Judgment> {
  return judgmentFrom(await askClaude(buildPrompt(evidence)), evidence);
}
