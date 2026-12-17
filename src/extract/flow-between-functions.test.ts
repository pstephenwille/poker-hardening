import type { Project } from "ts-morph";
import { describe, expect, test } from "vitest";
import { inputReachesOutput } from "../testing/flow-between-markers.ts";
import { findFlowsBetweenFunctions } from "./flow-between-functions.ts";
import { findFlowsWithinFunctions } from "./flow-within-functions.ts";

const findFlows = (project: Project) =>
  project
    .getSourceFiles()
    .filter((file) => !file.isDeclarationFile())
    .flatMap((file) => [
      ...findFlowsWithinFunctions(file),
      ...findFlowsBetweenFunctions(file),
    ]);

const reaches = (files: Record<string, string>) =>
  inputReachesOutput(files, findFlows);

describe("Following a value through functions in the codebase", () => {
  test.each([
    [
      "a function's result",
      "function same(value: any) { return value; } output(same(input()));",
    ],
    [
      "a function called before it is declared",
      "output(same(input())); function same(value: any) { return value; }",
    ],
    [
      "an arrow function that returns an expression",
      "const same = (value: any) => value; output(same(input()));",
    ],
    [
      "an arrow function with a body",
      "const same = (value: any) => { return value; }; output(same(input()));",
    ],
    [
      "a method",
      "class Box { same(value: any) { return value; } } output(new Box().same(input()));",
    ],
    [
      "a function that uses its argument itself",
      "function show(value: any) { output(value); } show(input());",
    ],
    [
      "a destructured parameter",
      "function pick({ value }: any) { return value; } output(pick({ value: input() }));",
    ],
    [
      "a rest parameter",
      'function last(...values: any[]) { return values; } output(last("", input()));',
    ],
    [
      "one of several returns",
      'function check(value: any) { if (!value) { return "/"; } return value; } output(check(input()));',
    ],
    [
      "two functions in a row",
      "const a = (value: any) => value; const b = (value: any) => a(value); output(b(input()));",
    ],
  ])("a value flows through %s", (_label, code) => {
    expect(reaches({ "main.ts": code })).toBe(true);
  });

  test.each([
    [
      "a function that returns something else",
      'function fixed(value: any) { return "/"; } output(fixed(input()));',
    ],
    [
      "a return inside a nested function",
      'function outer(value: any) { const inner = () => { return value; }; inner(); return "/"; } output(outer(input()));',
    ],
    [
      "a different parameter",
      "function second(a: any, b: any) { return b; } output(second(input(), 1));",
    ],
  ])("a value does not flow through %s", (_label, code) => {
    expect(reaches({ "main.ts": code })).toBe(false);
  });

  test("a value flows through a function in another file", () => {
    expect(
      reaches({
        "same.ts": "export function same(value: any) { return value; }",
        "main.ts": 'import { same } from "./same.ts"; output(same(input()));',
      }),
    ).toBe(true);
  });

  test("a value flows through a function re-exported under another name", () => {
    expect(
      reaches({
        "same.ts": "export const same = (value: any) => value;",
        "index.ts": 'export { same as echo } from "./same.ts";',
        "main.ts": 'import { echo } from "./index.ts"; output(echo(input()));',
      }),
    ).toBe(true);
  });
});

describe("Following a value through a function handed out as an object's property", () => {
  test.each([
    [
      "a property named after the function",
      "const same = (value: any) => value; const tools = { same }; output(tools.same(input()));",
    ],
    [
      "a property given the function",
      "const same = (value: any) => value; const tools = { copy: same }; output(tools.copy(input()));",
    ],
    [
      "a property that holds the function itself",
      "const tools = { same: (value: any) => value }; output(tools.same(input()));",
    ],
    [
      "an object returned by a function",
      "function createTools() { function same(value: any) { return value; } return { same }; } const tools = createTools(); output(tools.same(input()));",
    ],
  ])("the value comes back from %s", (_label, code) => {
    expect(reaches({ "main.ts": code })).toBe(true);
  });

  test("the function's own code decides, so a fixed result stops the value", () => {
    const code =
      'function createTools() { function fixed(value: any) { return "/"; } return { fixed }; } output(createTools().fixed(input()));';

    expect(reaches({ "main.ts": code })).toBe(false);
  });

  test("the value reaches code inside the function", () => {
    const code =
      "const show = (value: any) => { output(value); }; const tools = { show }; tools.show(input());";

    expect(reaches({ "main.ts": code })).toBe(true);
  });
});

describe("Following a value through code outside the codebase, which is assumed to pass it on", () => {
  test.each([
    ["a function's argument", "output(outside(input()));"],
    ["a method's argument", "output(library.parse(input()));"],
    ["a constructor's argument", "output(new Outside(input()));"],
    ["the object a method is called on", "output(input().trim());"],
    ["an optional method call", "output(input()?.trim());"],
  ])("a value flows through outside code by %s", (_label, code) => {
    expect(
      reaches({
        "outside.d.ts":
          "declare function outside(value: any): any; declare const library: { parse(value: any): any }; declare class Outside { constructor(value: any); }",
        "main.ts": code,
      }),
    ).toBe(true);
  });
});
