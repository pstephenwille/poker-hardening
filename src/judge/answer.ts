import * as zod from "zod";

/** The reasoning comes first so that the severity is written with it in view. */
export const Answer = zod.strictObject({
  reasoning: zod.string(),
  severity: zod.enum(["none", "low", "medium", "high", "critical"]),
});

export const ANSWER_JSON_SCHEMA = JSON.stringify(zod.toJSONSchema(Answer));
