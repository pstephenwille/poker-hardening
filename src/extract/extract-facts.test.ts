import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { extractFacts } from "./extract-facts.ts";
import { loadCodebase } from "./load-codebase.ts";

function readFacts() {
  const folder = temporaryFolder();
  extractFacts(loadCodebase("practice-app"), "practice-app", folder);
  return (relation: string) =>
    readFileSync(join(folder, `${relation}.facts`), "utf8")
      .trimEnd()
      .split("\n")
      .map((row) => row.split("\t"));
}

describe("The facts written for the practice app", () => {
  test("places are named by file, start and end", () => {
    const facts = readFacts();

    expect(facts("source")).toContainEqual(["src/app.ts:12:18-12:37"]);
    expect(facts("node")).toContainEqual([
      "src/app.ts:12:18-12:37",
      "src/app.ts",
      "12",
      "18",
      "12",
      "37",
    ]);
  });

  test("there is one source per query value and one sink per Hono redirect", () => {
    const facts = readFacts();

    expect(facts("source")).toHaveLength(5);
    expect(facts("sink")).toHaveLength(5);
    expect(facts("sink").every(([, kind]) => kind === "open-redirect")).toBe(
      true,
    );
  });

  test("every place in a flow, source or sink is a recorded node", () => {
    const facts = readFacts();
    const nodes = new Set(facts("node").map(([place]) => place));

    const mentioned = [
      ...facts("flow").flat(),
      ...facts("source").map(([place]) => place),
      ...facts("sink").map(([place]) => place),
    ];

    expect(mentioned.filter((place) => !nodes.has(place))).toEqual([]);
  });

  test("no fact is recorded twice", () => {
    const facts = readFacts();
    const rows = facts("flow").map((row) => row.join("\t"));

    expect(new Set(rows).size).toBe(rows.length);
  });
});
