import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { readRows } from "./read-rows.ts";
import { runSouffle } from "./run-souffle.ts";

interface Facts {
  flow?: string[][];
  source?: string[][];
  sink?: string[][];
  cookieWrite?: string[][];
  cookieRead?: string[][];
}

const toRows = (rows: string[][] = []) =>
  rows.map((row) => `${row.join("\t")}\n`).join("");

function query(facts: Facts) {
  const folder = temporaryFolder({
    "flow.facts": toRows(facts.flow),
    "source.facts": toRows(facts.source),
    "sink.facts": toRows(facts.sink),
    "cookieWrite.facts": toRows(facts.cookieWrite),
    "cookieRead.facts": toRows(facts.cookieRead),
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

describe("A value written to a cookie comes back wherever that cookie is read", () => {
  const throughCookie = (writtenName: string, readName: string) =>
    query({
      source: [["input"]],
      flow: [
        ["input", "written value"],
        ["read value", "destination"],
      ],
      cookieWrite: [[writtenName, "written value"]],
      cookieRead: [[readName, "read value"]],
      sink: [["destination", REDIRECT]],
    });

  test("the path goes through the cookie", () => {
    const { candidates, steps } = throughCookie("next", "next");

    expect(candidates).toEqual([["input", "destination"]]);
    expect(steps).toContainEqual([
      "input",
      "destination",
      "written value",
      "read value",
    ]);
  });

  test("another cookie does not continue the path", () => {
    expect(throughCookie("next", "theme").candidates).toEqual([]);
  });

  test.each([
    ["written", "*", "next"],
    ["read", "next", "*"],
  ])(
    "if the %s name is unknown, it could be that cookie",
    (_use, writtenName, readName) => {
      expect(throughCookie(writtenName, readName).candidates).toEqual([
        ["input", "destination"],
      ]);
    },
  );
});
