import { describe, expect, test } from "vitest";
import { PRACTICE_APP, routeOf } from "../planted/right-answers.ts";
import { practiceAppCandidates } from "../testing/practice-app.ts";
import { excerptsAlong } from "./excerpts.ts";
import { loadCodebase } from "./load-codebase.ts";
import { placeOf } from "./place.ts";

function excerptsForRoute(route: string) {
  const candidate = practiceAppCandidates().find(
    (found) => routeOf(found) === route,
  );
  return excerptsAlong(
    candidate?.path ?? [],
    loadCodebase(PRACTICE_APP),
    PRACTICE_APP,
  );
}

const codeOf = (route: string) =>
  excerptsForRoute(route)
    .map((excerpt) => excerpt.code)
    .join("\n");

describe("The code collected for a candidate", () => {
  test("includes the route and the check in another file", () => {
    expect(codeOf("/account")).toContain('.get("/account"');
    expect(codeOf("/account")).toContain("export function sameAppPath");
  });

  test("includes constants that the code on the path refers to", () => {
    expect(codeOf("/account")).toContain(
      'const APP_ORIGIN = "https://app.invalid"',
    );
  });

  test("leaves out routes that are not on the path", () => {
    expect(codeOf("/account")).not.toContain('.get("/invite"');
  });

  test("lists each piece of code once, with its file and first line", () => {
    const excerpts = excerptsForRoute("/account");
    const locations = excerpts.map(
      ({ file, startLine }) => `${file}:${startLine}`,
    );

    expect(locations).toContain("src/same-app-path.ts:4");
    expect(new Set(locations).size).toBe(locations.length);
  });

  test("includes a helper that only checks the value", () => {
    const codebase = loadCodebase(PRACTICE_APP);
    const file = codebase.createSourceFile(
      `${PRACTICE_APP}/src/extra.ts`,
      `
      const ALLOWED = ["/a"];
      function isAllowed(path: string) { return ALLOWED.includes(path); }
      export function choose(path: string) { return isAllowed(path) ? path : "/"; }
    `,
    );
    const parameter = file.getFunctionOrThrow("choose").getParameters()[0];
    if (!parameter) {
      throw new Error("choose has no parameter");
    }

    const excerpts = excerptsAlong(
      [placeOf(parameter.getNameNode(), PRACTICE_APP)],
      codebase,
      PRACTICE_APP,
    );

    expect(excerpts.map((excerpt) => excerpt.code.trim())).toEqual([
      expect.stringContaining("function choose"),
      expect.stringContaining("function isAllowed"),
      expect.stringContaining("const ALLOWED"),
    ]);
  });
});
