import type { Project } from "ts-morph";
import { describe, expect, test } from "vitest";
import { inputReachesOutput } from "../testing/flow-between-markers.ts";
import { findFlowsBetweenFunctions } from "./flow-between-functions.ts";
import { findFlowsIntoComponents } from "./flow-into-components.ts";
import { findFlowsWithinFunctions } from "./flow-within-functions.ts";

const findFlows = (project: Project) =>
  project
    .getSourceFiles()
    .filter((file) => !file.isDeclarationFile())
    .flatMap((file) => [
      ...findFlowsWithinFunctions(file),
      ...findFlowsBetweenFunctions(file),
      ...findFlowsIntoComponents(file),
    ]);

const reaches = (files: Record<string, string>) =>
  inputReachesOutput(files, findFlows);

describe("Following a value from a JSX attribute into the component's props", () => {
  test.each([
    [
      "a destructured prop",
      "function Banner({ html }: any) { output(html); return null; } export const page = <Banner html={input()} />;",
    ],
    [
      "a destructured prop under another name",
      "function Banner({ html: markup }: any) { output(markup); return null; } export const page = <Banner html={input()} />;",
    ],
    [
      "a prop read from a props object",
      "function Banner(props: any) { output(props.html); return null; } export const page = <Banner html={input()} />;",
    ],
    [
      "an arrow function component",
      "const Banner = ({ html }: any) => { output(html); return null; }; export const page = <Banner html={input()} />;",
    ],
    [
      "a component with children",
      "function Banner({ html }: any) { output(html); return null; } export const page = <Banner html={input()}>Hello</Banner>;",
    ],
  ])("reaches %s", (_situation, code) => {
    expect(reaches({ "page.tsx": code })).toBe(true);
  });

  test("reaches a component imported from another file", () => {
    expect(
      reaches({
        "banner.tsx":
          "export function Banner({ html }: any) { output(html); return null; }",
        "page.tsx":
          'import { Banner } from "./banner.tsx"; export const page = <Banner html={input()} />;',
      }),
    ).toBe(true);
  });

  test("does not reach another destructured prop", () => {
    expect(
      reaches({
        "page.tsx":
          'function Banner({ html, title }: any) { output(title); return null; } export const page = <Banner html={input()} title="Welcome" />;',
      }),
    ).toBe(false);
  });
});
