import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { scan } from "./scan.ts";
import { claudeThatAnswers } from "./testing/claude-stand-in.ts";
import { PRACTICE_APP } from "./testing/practice-app.ts";
import { sarifProblems } from "./testing/sarif-problems.ts";
import { temporaryFolder } from "./testing/temporary-folder.ts";

const FINDING = { text: '{"reasoning":"Any site.","severity":"medium"}' };
const PLANTED_CANDIDATES = 4;

function filesIn(folder: string): Map<string, string> {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => !path.includes("node_modules"));
  return new Map(files.map((path) => [path, readFileSync(path, "utf8")]));
}

describe("Scanning the practice app", () => {
  test("counts each candidate by its judgment", async () => {
    const { client } = claudeThatAnswers(FINDING);

    const result = await scan(PRACTICE_APP, client, temporaryFolder());

    expect(result.counts).toEqual({
      finding: PLANTED_CANDIDATES,
      cleared: 0,
      unjudged: 0,
    });
  });

  test("keeps the facts, the query results and a valid report together", async () => {
    const { client } = claudeThatAnswers(FINDING);

    const { folder, reportPath } = await scan(
      PRACTICE_APP,
      client,
      temporaryFolder(),
    );

    expect(readdirSync(folder).sort()).toEqual([
      "facts",
      "query",
      "report.sarif",
    ]);
    const report = JSON.parse(readFileSync(reportPath, "utf8"));
    expect(sarifProblems(report)).toEqual([]);
    expect(report.runs[0].results).toHaveLength(PLANTED_CANDIDATES);
  });

  test("leaves the app's files as they were", async () => {
    const { client } = claudeThatAnswers(FINDING);
    const before = filesIn(PRACTICE_APP);

    await scan(PRACTICE_APP, client, temporaryFolder());

    expect(filesIn(PRACTICE_APP)).toEqual(before);
  });

  test("leaves an earlier scan's folder as it was", async () => {
    const { client } = claudeThatAnswers(FINDING);
    const runsFolder = temporaryFolder();
    const earlier = await scan(PRACTICE_APP, client, runsFolder);
    const earlierFiles = filesIn(earlier.folder);

    const later = await scan(PRACTICE_APP, client, runsFolder);

    expect(later.folder).not.toBe(earlier.folder);
    expect(filesIn(earlier.folder)).toEqual(earlierFiles);
  });
});

describe("When Claude declines one candidate", () => {
  test("the others are still judged", async () => {
    const { client } = claudeThatAnswers(FINDING, { stop_reason: "refusal" });

    const result = await scan(PRACTICE_APP, client, temporaryFolder());

    expect(result.counts).toEqual({
      finding: PLANTED_CANDIDATES - 1,
      cleared: 0,
      unjudged: 1,
    });
  });
});

describe("When Claude cannot be reached", () => {
  test("the scan fails and writes no report", async () => {
    const { client } = claudeThatAnswers({ status: 401 });
    const runsFolder = temporaryFolder();

    await expect(scan(PRACTICE_APP, client, runsFolder)).rejects.toThrow(
      "ANTHROPIC_API_KEY",
    );

    const [folder = ""] = readdirSync(runsFolder);
    expect(existsSync(join(runsFolder, folder, "report.sarif"))).toBe(false);
  });
});

describe("Scanning code with nothing to report", () => {
  test("writes a report with no results and never asks Claude", async () => {
    const { client, requests } = claudeThatAnswers(FINDING);
    const codebase = temporaryFolder({
      "tsconfig.json": "{}",
      "main.ts": "export const greeting = 'hello';",
    });

    const { counts, reportPath } = await scan(
      codebase,
      client,
      temporaryFolder(),
    );

    expect(counts).toEqual({ finding: 0, cleared: 0, unjudged: 0 });
    expect(requests).toEqual([]);
    expect(
      JSON.parse(readFileSync(reportPath, "utf8")).runs[0].results,
    ).toEqual([]);
  });
});
