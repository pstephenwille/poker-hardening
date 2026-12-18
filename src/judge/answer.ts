import * as zod from "zod";

const SanitizerAnswer = zod.strictObject({
  file: zod.string(),
  functionName: zod.string(),
});

export type SanitizerName = zod.infer<typeof SanitizerAnswer>;

/** The reasoning comes first so that the severity is written with it in view. */
export const Answer = zod.strictObject({
  reasoning: zod.string(),
  severity: zod.enum(["none", "low", "medium", "high", "critical"]),
  sanitizer: SanitizerAnswer.nullable(),
});

export type Answer = zod.infer<typeof Answer>;

/** Claude Code rejects the newer schema version that Zod writes by default. */
export const ANSWER_JSON_SCHEMA = JSON.stringify(
  zod.toJSONSchema(Answer, { target: "draft-7" }),
);
