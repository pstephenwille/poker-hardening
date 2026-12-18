import type pg from "pg";
import { findStoredAnswer, storeAnswer } from "../database/verdicts.ts";
import { Answer } from "./answer.ts";
import {
  type AskClaude,
  JUDGE_MODEL,
  questionFingerprintOf,
} from "./ask-claude-code.ts";
import type { Evidence } from "./evidence.ts";
import { buildPrompt } from "./prompt.ts";
import {
  type Judgment,
  judgmentFromAnswer,
  requestJudgment,
} from "./request-judgment.ts";

export interface CandidateJudgment {
  judgment: Judgment;
  isReused: boolean;
}

async function reusableAnswer(
  database: pg.Pool,
  questionFingerprint: string,
): Promise<Answer | undefined> {
  const stored = Answer.safeParse(
    await findStoredAnswer(database, questionFingerprint),
  );
  return stored.success ? stored.data : undefined;
}

/**
 * A stored answer goes through the same checks as a new one. Only an answer that passed
 * them is stored, so a candidate without one is asked about again.
 */
export async function judgeCandidate(
  evidence: Evidence,
  askClaude: AskClaude,
  database: pg.Pool,
): Promise<CandidateJudgment> {
  const questionFingerprint = questionFingerprintOf(buildPrompt(evidence));
  const reusable = await reusableAnswer(database, questionFingerprint);
  if (reusable) {
    return { judgment: judgmentFromAnswer(reusable, evidence), isReused: true };
  }
  const { judgment, answer } = await requestJudgment(evidence, askClaude);
  if (answer) {
    await storeAnswer(database, {
      questionFingerprint,
      judgeModel: JUDGE_MODEL,
      answer,
    });
  }
  return { judgment, isReused: false };
}
