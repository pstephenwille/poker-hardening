import type pg from "pg";
import { storeAnswer } from "../database/verdicts.ts";
import {
  type AskClaude,
  JUDGE_MODEL,
  questionFingerprintOf,
} from "./ask-claude-code.ts";
import type { Evidence } from "./evidence.ts";
import { buildPrompt } from "./prompt.ts";
import { type Judgment, requestJudgment } from "./request-judgment.ts";

/** Only an answer that passed every check is stored, so a candidate without one is asked about again. */
export async function judgeCandidate(
  evidence: Evidence,
  askClaude: AskClaude,
  database: pg.Pool,
): Promise<Judgment> {
  const { judgment, answer } = await requestJudgment(evidence, askClaude);
  if (answer) {
    await storeAnswer(database, {
      questionFingerprint: questionFingerprintOf(buildPrompt(evidence)),
      judgeModel: JUDGE_MODEL,
      answer,
    });
  }
  return judgment;
}
