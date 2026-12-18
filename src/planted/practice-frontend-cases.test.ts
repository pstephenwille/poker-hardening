import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  PLANTED_IN_FRONTEND,
  PRACTICE_FRONTEND,
} from "./practice-frontend-cases.ts";

const declaredComponents = () =>
  readdirSync(join(PRACTICE_FRONTEND, "src"))
    .flatMap((name) =>
      [
        ...readFileSync(join(PRACTICE_FRONTEND, "src", name), "utf8").matchAll(
          /^export function (\w+)/gm,
        ),
      ].map((match) => match[1]),
    )
    .sort();

describe("The cases planted in the practice frontend", () => {
  test("each names a component that the practice frontend declares", () => {
    const components = PLANTED_IN_FRONTEND.map(({ component }) => component);

    expect(declaredComponents()).toEqual(expect.arrayContaining(components));
  });

  test("each component has at most one right answer for each kind", () => {
    const cases = PLANTED_IN_FRONTEND.map(
      ({ component, kind }) => `${component} ${kind}`,
    );

    expect(new Set(cases).size).toBe(cases.length);
  });

  test("they cover findings, cleared look-alikes and code that isn't a candidate, for both kinds", () => {
    const answers = new Set(
      PLANTED_IN_FRONTEND.map(({ kind, answer }) => `${kind} ${answer}`),
    );

    expect([...answers].sort()).toEqual([
      "open-redirect cleared",
      "open-redirect finding",
      "xss cleared",
      "xss finding",
      "xss no candidate",
    ]);
  });
});
