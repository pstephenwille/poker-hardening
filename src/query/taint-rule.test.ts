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
  recognizedSanitizer?: string[][];
  callArgument?: string[][];
  callResult?: string[][];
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
    "recognizedSanitizer.facts": toRows(facts.recognizedSanitizer),
    "callArgument.facts": toRows(facts.callArgument),
    "callResult.facts": toRows(facts.callResult),
  });
  runSouffle({
    rulePath: "rules/taint.dl",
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

    expect(candidates).toEqual([["input", "input", REDIRECT]]);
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

    expect(candidates).toEqual([["input", "destination", REDIRECT]]);
    expect(steps).toEqual([
      ["input", "destination", REDIRECT, "input", "variable"],
      ["input", "destination", REDIRECT, "variable", "destination"],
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

    expect(candidates).toEqual([["input", "destination", REDIRECT]]);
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

    expect(candidates).toEqual([["input", "destination", REDIRECT]]);
    expect(steps).toContainEqual([
      "input",
      "destination",
      REDIRECT,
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
        ["input", "destination", REDIRECT],
      ]);
    },
  );
});

describe("A recognized sanitizer's result can be trusted", () => {
  const SANITIZED = [
    ["input", "sanitized value"],
    ["sanitized value", "destination"],
  ];

  test("so a path through it is not a candidate", () => {
    const { candidates, steps } = query({
      source: [["input"]],
      flow: SANITIZED,
      recognizedSanitizer: [["sanitized value", REDIRECT]],
      sink: [["destination", REDIRECT]],
    });

    expect(candidates).toEqual([]);
    expect(steps).toEqual([]);
  });

  test("but a direct path beside it still is, and only that path is shown", () => {
    const { candidates, steps } = query({
      source: [["input"]],
      flow: [...SANITIZED, ["input", "destination"]],
      recognizedSanitizer: [["sanitized value", REDIRECT]],
      sink: [["destination", REDIRECT]],
    });

    expect(candidates).toEqual([["input", "destination", REDIRECT]]);
    expect(steps).toEqual([
      ["input", "destination", REDIRECT, "input", "destination"],
    ]);
  });

  test("only for the kind of sink it was approved for", () => {
    const { candidates } = query({
      source: [["input"]],
      flow: SANITIZED,
      recognizedSanitizer: [["sanitized value", "another-kind"]],
      sink: [["destination", REDIRECT]],
    });

    expect(candidates).toEqual([["input", "destination", REDIRECT]]);
  });
});

const XSS = "xss";

describe("A sink of several kinds", () => {
  test("gives a candidate of each kind, along the same path", () => {
    const { candidates, steps } = query({
      source: [["input"]],
      flow: [["input", "navigation"]],
      sink: [
        ["navigation", REDIRECT],
        ["navigation", XSS],
      ],
    });

    expect(candidates.sort()).toEqual([
      ["input", "navigation", REDIRECT],
      ["input", "navigation", XSS],
    ]);
    expect(steps.sort()).toEqual([
      ["input", "navigation", REDIRECT, "input", "navigation"],
      ["input", "navigation", XSS, "input", "navigation"],
    ]);
  });

  test("a sanitizer recognized for one kind leaves the other kind's candidate", () => {
    const { candidates } = query({
      source: [["input"]],
      flow: [
        ["input", "local path"],
        ["local path", "navigation"],
      ],
      sink: [
        ["navigation", REDIRECT],
        ["navigation", XSS],
      ],
      recognizedSanitizer: [["local path", REDIRECT]],
    });

    expect(candidates).toEqual([["input", "navigation", XSS]]);
  });
});

describe("A value that goes into a function comes back out only where that call returns", () => {
  const sharedHelper = {
    flow: [
      ["input", "search argument"],
      ["text", "tidied text"],
      ["goodbye result", "navigation"],
      ["search result", "rendered text"],
    ],
    callArgument: [
      ["search call", "search argument", "text"],
      ["goodbye call", "goodbye argument", "text"],
    ],
    callResult: [
      ["search call", "tidied text", "search result"],
      ["goodbye call", "tidied text", "goodbye result"],
    ],
    sink: [["navigation", REDIRECT]],
  };

  test("not at another call of the same function", () => {
    const { candidates } = query({ source: [["input"]], ...sharedHelper });

    expect(candidates).toEqual([]);
  });

  test("at its own call, with the steps into and out of the function", () => {
    const { candidates, steps } = query({
      source: [["input"]],
      ...sharedHelper,
      sink: [["rendered text", REDIRECT]],
    });

    expect(candidates).toEqual([["input", "rendered text", REDIRECT]]);
    expect(steps).toEqual(
      expect.arrayContaining([
        ["input", "rendered text", REDIRECT, "search argument", "text"],
        ["input", "rendered text", REDIRECT, "tidied text", "search result"],
      ]),
    );
  });

  test("through nested calls, back to the outer call that passed it in", () => {
    const { candidates } = query({
      source: [["input"]],
      flow: [
        ["input", "outer argument"],
        ["inner result", "outer return"],
        ["outer result", "destination"],
        ["other outer result", "other destination"],
      ],
      callArgument: [
        ["outer call", "outer argument", "outer parameter"],
        ["inner call", "outer parameter", "inner parameter"],
      ],
      callResult: [
        ["inner call", "inner parameter", "inner result"],
        ["outer call", "outer return", "outer result"],
        ["other outer call", "outer return", "other outer result"],
      ],
      sink: [
        ["destination", REDIRECT],
        ["other destination", REDIRECT],
      ],
    });

    expect(candidates).toEqual([["input", "destination", REDIRECT]]);
  });

  test("a source inside a function reaches every call of it", () => {
    const { candidates } = query({
      source: [["input in helper"]],
      callResult: [
        ["search call", "input in helper", "search result"],
        ["goodbye call", "input in helper", "goodbye result"],
      ],
      sink: [
        ["search result", REDIRECT],
        ["goodbye result", REDIRECT],
      ],
    });

    expect(candidates.sort()).toEqual([
      ["input in helper", "goodbye result", REDIRECT],
      ["input in helper", "search result", REDIRECT],
    ]);
  });

  test("a value passed into a function reaches a sink inside it", () => {
    const { candidates } = query({
      source: [["input"]],
      flow: [["parameter", "destination"]],
      callArgument: [["leave call", "input", "parameter"]],
      sink: [["destination", REDIRECT]],
    });

    expect(candidates).toEqual([["input", "destination", REDIRECT]]);
  });

  test("inside the function it went into, a value goes through another call and reaches a sink there", () => {
    const { candidates } = query({
      source: [["input"]],
      flow: [["inner parameter", "inner return"]],
      callArgument: [
        ["outer call", "input", "outer parameter"],
        ["inner call", "outer parameter", "inner parameter"],
      ],
      callResult: [["inner call", "inner return", "inner result"]],
      sink: [["inner result", REDIRECT]],
    });

    expect(candidates).toEqual([["input", "inner result", REDIRECT]]);
  });
});
