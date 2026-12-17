import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { readRows } from "./read-rows.ts";
import { runSouffle } from "./run-souffle.ts";

interface Facts {
  flow?: string[][];
  source?: string[][];
  sink?: string[][];
}

const toRows = (rows: string[][] = []) =>
  rows.map((row) => `${row.join("\t")}\n`).join("");

function query({ flow, source, sink }: Facts) {
  const folder = temporaryFolder({
    "flow.facts": toRows(flow),
    "source.facts": toRows(source),
    "sink.facts": toRows(sink),
  });
  runSouffle({
    rulePath: "rules/open-redirect.dl",
    factsFolder: folder,
    outputFolder: folder,
  });
  return {
    candidates: readRows(join(folder, "candidate.csv")),
    steps: readRows(join(folder, "candidateStep.csv")),
  };
}

const REDIRECT = "open-redirect";

describe("A path from a source to a redirect is a candidate", () => {
  test("finds a source that is itself the sink", () => {
    const { candidates, steps } = query({
      source: [["input"]],
      sink: [["input", REDIRECT]],
    });

    expect(candidates).toEqual([["input", "input"]]);
    expect(steps).toEqual([]);
  });

  test("finds a path of several steps and lists only the steps on it", () => {
    const { candidates, steps } = query({
      source: [["input"]],
      flow: [
        ["input", "variable"],
        ["variable", "destination"],
        ["variable", "log message"],
        ["constant", "destination"],
      ],
      sink: [["destination", REDIRECT]],
    });

    expect(candidates).toEqual([["input", "destination"]]);
    expect(steps).toEqual([
      ["input", "destination", "input", "variable"],
      ["input", "destination", "variable", "destination"],
    ]);
  });

  test("finishes when values flow in a loop", () => {
    const { candidates } = query({
      source: [["input"]],
      flow: [
        ["input", "a"],
        ["a", "b"],
        ["b", "a"],
        ["b", "destination"],
      ],
      sink: [["destination", REDIRECT]],
    });

    expect(candidates).toEqual([["input", "destination"]]);
  });
});

describe("Anything else is not a candidate", () => {
  test("finds nothing when no path joins a source to a sink", () => {
    const { candidates } = query({
      source: [["input"]],
      flow: [
        ["input", "log message"],
        ["destination", "input"],
      ],
      sink: [["destination", REDIRECT]],
    });

    expect(candidates).toEqual([]);
  });

  test("ignores sinks of another kind", () => {
    const { candidates } = query({
      source: [["input"]],
      flow: [["input", "page"]],
      sink: [["page", "another-kind"]],
    });

    expect(candidates).toEqual([]);
  });
});
