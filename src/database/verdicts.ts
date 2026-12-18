import type pg from "pg";
import type { Answer } from "../judge/answer.ts";

export interface StoredAnswer {
  questionFingerprint: string;
  judgeModel: string;
  answer: Answer;
}

/** An answer is stored again only when the one before it can't be used, so it replaces that one. */
export async function storeAnswer(
  database: pg.Pool,
  { questionFingerprint, judgeModel, answer }: StoredAnswer,
): Promise<void> {
  await database.query(
    `insert into verdicts (question_fingerprint, judge_model, answer)
     values ($1, $2, $3)
     on conflict (question_fingerprint) do update
       set judge_model = excluded.judge_model,
           answer = excluded.answer,
           judged_at = now()`,
    [questionFingerprint, judgeModel, answer],
  );
}

/** The answer is returned as it was stored, to be checked again by whoever uses it. */
export async function findStoredAnswer(
  database: pg.Pool,
  questionFingerprint: string,
): Promise<unknown> {
  const { rows } = await database.query<{ answer: unknown }>(
    "select answer from verdicts where question_fingerprint = $1",
    [questionFingerprint],
  );
  return rows[0]?.answer;
}
