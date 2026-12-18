import { readFileSync } from "node:fs";
import type { Log } from "sarif";
import { describe, expect, test } from "vitest";
import { PRACTICE_APP } from "../planted/right-answers.ts";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { runCodeql } from "./run-codeql.ts";

const SECONDS_FOR_CODEQL = 180;

function redirectLines(reportPath: string): string[] {
  const report: Log = JSON.parse(readFileSync(reportPath, "utf8"));
  return (report.runs[0]?.results ?? []).map((result) => {
    const location = result.locations?.[0]?.physicalLocation;
    return `${location?.artifactLocation?.uri}:${location?.region?.startLine}`;
  });
}

describe("CodeQL, taught about Hono, on the practice app", () => {
  test(
    "reports /continue and /welcome, and misses the other planted redirects",
    () => {
      const reportPath = runCodeql(PRACTICE_APP, temporaryFolder());

      expect(redirectLines(reportPath).sort()).toEqual([
        "src/app.ts:16",
        "src/app.ts:18",
      ]);
    },
    SECONDS_FOR_CODEQL * 1000,
  );
});
