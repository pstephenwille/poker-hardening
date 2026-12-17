import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { runSouffle } from "./run-souffle.ts";

const COPY_RULE = `
  .decl word(text: symbol)
  .input word
  .decl copy(text: symbol)
  .output copy
  copy(text) :- word(text).
`;

describe("Running a rule that works", () => {
  test("reads facts and writes what the rule finds", () => {
    const folder = temporaryFolder({
      "copy.dl": COPY_RULE,
      "facts/word.facts": "ace\nking\n",
    });

    runSouffle({
      rulePath: join(folder, "copy.dl"),
      factsFolder: join(folder, "facts"),
      outputFolder: join(folder, "query"),
    });

    expect(readFileSync(join(folder, "query/copy.csv"), "utf8")).toBe(
      "ace\nking\n",
    );
  });
});

describe("Running a rule that cannot work", () => {
  test("stops with Soufflé's message when a rule is wrong", () => {
    const folder = temporaryFolder({ "wrong.dl": "copy(text) :- word(text)." });

    expect(() =>
      runSouffle({
        rulePath: join(folder, "wrong.dl"),
        factsFolder: folder,
        outputFolder: folder,
      }),
    ).toThrow(/wrong\.dl failed[\s\S]*Undefined relation/);
  });

  test("stops when a fact file is missing", () => {
    const folder = temporaryFolder({ "copy.dl": COPY_RULE });

    expect(() =>
      runSouffle({
        rulePath: join(folder, "copy.dl"),
        factsFolder: folder,
        outputFolder: folder,
      }),
    ).toThrow(/copy\.dl failed[\s\S]*word\.facts/);
  });

  test("says how to install Soufflé when it is missing", () => {
    const folder = temporaryFolder({ "copy.dl": COPY_RULE });

    expect(() =>
      runSouffle({
        rulePath: join(folder, "copy.dl"),
        factsFolder: folder,
        outputFolder: folder,
        command: join(folder, "no-such-program"),
      }),
    ).toThrow("scripts/install-souffle.sh");
  });
});
