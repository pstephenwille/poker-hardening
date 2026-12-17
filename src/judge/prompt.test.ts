import { describe, expect, test } from "vitest";
import planted from "../../practice-app/planted.json" with { type: "json" };
import { routesAnswered } from "../planted/right-answers.ts";
import { practiceAppEvidence } from "../testing/practice-app.ts";
import { buildPrompt } from "./prompt.ts";

describe("What Claude is shown about a candidate", () => {
  test("shows the path in order, with the code at each step", () => {
    const { question } = buildPrompt(practiceAppEvidence("/continue"));

    expect(question).toContain(
      [
        '1. src/app.ts:15 `c.req.query("next")`',
        '2. src/app.ts:15 `c.req.query("next") ?? HOME`',
        "3. src/app.ts:15 `next`",
        "4. src/app.ts:16 `next`",
      ].join("\n"),
    );
  });

  test("shows the code of a check in another file, with line numbers", () => {
    const { question } = buildPrompt(practiceAppEvidence("/account"));

    expect(question).toContain("src/same-app-path.ts");
    expect(question).toContain(
      "4 | export function sameAppPath(path: string | undefined): string {",
    );
  });

  test.each(routesAnswered("finding", "cleared"))(
    "does not reveal the right answer for %s",
    (route) => {
      const { instructions, question } = buildPrompt(
        practiceAppEvidence(route),
      );

      for (const { why } of planted) {
        expect(`${instructions}\n${question}`).not.toContain(why);
      }
      expect(question).not.toMatch(/planted|practice/i);
    },
  );
});
