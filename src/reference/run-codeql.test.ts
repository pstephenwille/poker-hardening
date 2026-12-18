import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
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
      const folder = temporaryFolder();

      const reportPath = runCodeql(PRACTICE_APP, folder);

      expect(reportPath).toBe(join(folder, "codeql.sarif"));
      expect(existsSync(join(folder, "codeql-database"))).toBe(true);
      expect(redirectLines(reportPath).sort()).toEqual([
        "src/app.ts:16",
        "src/app.ts:18",
      ]);
    },
    SECONDS_FOR_CODEQL * 1000,
  );
});

describe("When CodeQL can't run", () => {
  test("because it isn't installed, it says how to install it", () => {
    expect(() =>
      runCodeql(
        PRACTICE_APP,
        temporaryFolder(),
        "codeql-that-is-not-installed",
      ),
    ).toThrow(
      new Error("CodeQL is not installed. Run scripts/install-codeql.sh"),
    );
  });

  test(
    "because there is no code to analyze, it passes on CodeQL's reason",
    () => {
      expect(() => runCodeql(temporaryFolder(), temporaryFolder())).toThrow(
        /^CodeQL could not analyze .+: CodeQL did not detect any code written in languages supported/,
      );
    },
    SECONDS_FOR_CODEQL * 1000,
  );
});
