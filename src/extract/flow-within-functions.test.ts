import type { Project } from "ts-morph";
import { describe, expect, test } from "vitest";
import { inputReachesOutput } from "../testing/flow-between-markers.ts";
import { findFlowsWithinFunctions } from "./flow-within-functions.ts";

const findFlows = (project: Project) =>
  project
    .getSourceFiles()
    .filter((file) => !file.isDeclarationFile())
    .flatMap(findFlowsWithinFunctions);

const reaches = (code: string) =>
  inputReachesOutput({ "main.ts": code }, findFlows);

describe("Following a value within a function", () => {
  test.each([
    ["a variable", "const value = input(); output(value);"],
    ["two variables", "const a = input(); const b = a; output(b);"],
    ["an assignment", 'let value = ""; value = input(); output(value);'],
    [
      "an appending assignment",
      'let value = ""; value += input(); output(value);',
    ],
    ["a closure", "const value = input(); const run = () => output(value);"],
    ["a fallback with ??", 'output(input() ?? "");'],
    ["a fallback with ||", 'output("" || input());'],
    ["&&", "output(true && input());"],
    ["joining strings", 'output("/" + input());'],
    ["the first choice of a condition", 'output(true ? input() : "");'],
    ["the second choice of a condition", 'output(true ? "" : input());'],
    ["a template string", `output(\`/\${input()}\`);`],
    ["await", "async function run() { output(await input()); }"],
    ["parentheses", "output((input()));"],
    ["a type assertion", "output(input() as string);"],
    ["satisfies", "output(input() satisfies string);"],
    ["a non-null assertion", "output(input()!);"],
    ["a property", "output(input().pathname);"],
    ["an optional property", "output(input()?.pathname);"],
    ["an index", "output(input()[0]);"],
    ["an object", "const box = { value: input() }; output(box.value);"],
    ["a shorthand property", "const value = input(); output({ value });"],
    ["a spread object", "output({ ...input() });"],
    ["an array", "output([input()]);"],
    ["a spread array", "output([...input()]);"],
    ["object destructuring", "const { value } = input(); output(value);"],
    ["nested destructuring", "const { a: { b } } = input(); output(b);"],
    ["array destructuring", "const [value] = input(); output(value);"],
    [
      "a destructuring default",
      "const { value = input() } = {}; output(value);",
    ],
    ["a loop", "for (const value of input()) output(value);"],
  ])("a value flows through %s", (_label, code) => {
    expect(reaches(code)).toBe(true);
  });

  test.each([
    ["a comparison", 'output(input() === "/");'],
    ["the test of a condition", 'output(input() ? "/a" : "/b");'],
    [
      "another variable",
      'const value = input(); const other = ""; output(other);',
    ],
    [
      "a variable of the same name elsewhere",
      'function a() { const value = input(); return value; } function b() { const value = ""; output(value); }',
    ],
  ])("a value does not flow through %s", (_label, code) => {
    expect(reaches(code)).toBe(false);
  });

  test("a check does not stop a value", () => {
    expect(
      reaches(`
      const path = input();
      if (path.startsWith("/")) {
        output(path);
      }
    `),
    ).toBe(true);
  });
});
