import { readFileSync } from "node:fs";
import AjvForDraft04 from "ajv-draft-04";
import addFormats from "ajv-formats";

const officialSchema = JSON.parse(
  readFileSync(
    new URL("./schemas/sarif-schema-2.1.0.json", import.meta.url),
    "utf8",
  ),
);

export function sarifProblems(report: unknown): string[] {
  const validator = new AjvForDraft04.default({
    strict: false,
    allErrors: true,
  });
  addFormats.default(validator);
  const isValid = validator.compile(officialSchema);
  return isValid(report)
    ? []
    : (isValid.errors ?? []).map(
        (problem) => `${problem.instancePath} ${problem.message}`,
      );
}
