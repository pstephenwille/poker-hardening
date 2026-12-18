import { describe, expect, test } from "vitest";
import planted from "../../practice-app/planted.json" with { type: "json" };
import { routesAnswered } from "../planted/right-answers.ts";
import { exampleEvidence } from "../testing/example-evidence.ts";
import { practiceAppEvidence } from "../testing/practice-app.ts";
import type { Evidence } from "./evidence.ts";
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

  test("says that a call whose code is missing was assumed to pass its input on", () => {
    const { instructions } = buildPrompt(practiceAppEvidence("/continue"));

    expect(instructions).toContain(
      "When the code of a call is not shown, the analyzer could not find it and assumed that the result depends on the input.",
    );
  });

  test("says that a step from writing to reading a cookie joins two requests", () => {
    const { instructions } = buildPrompt(practiceAppEvidence("/resume"));

    expect(instructions).toContain(
      "The path can go from writing a cookie to reading it in a later request.",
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

function asXss(evidence: Evidence): Evidence {
  return { ...evidence, candidate: { ...evidence.candidate, kind: "xss" } };
}

describe("What Claude is asked about each kind of candidate", () => {
  describe("an open redirect", () => {
    test("asks whether some input sends the browser to another site", () => {
      const { instructions, question } = buildPrompt(exampleEvidence());

      expect(instructions).toMatch(
        /^You review code for open redirects \(CWE-601\)/,
      );
      expect(question).toContain(
        "## Path from the query string to the redirect",
      );
    });
  });

  describe("an XSS candidate", () => {
    test("asks whether some input makes the browser run an attacker's script", () => {
      const { instructions, question } = buildPrompt(asXss(exampleEvidence()));

      expect(instructions).toMatch(
        /^You review code for cross-site scripting \(CWE-79\)/,
      );
      expect(instructions).toContain("a javascript: URL runs a script");
      expect(question).toContain(
        "## Path from the page's URL to where the browser uses it",
      );
    });

    test("leaves redirects to another site to the open redirect question", () => {
      const { instructions } = buildPrompt(asXss(exampleEvidence()));

      expect(instructions).toContain(
        "Sending the browser to another site is not cross-site scripting.",
      );
    });
  });
});
