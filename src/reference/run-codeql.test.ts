import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Log, Result } from "sarif";
import { describe, expect, test } from "vitest";
import { PRACTICE_FRONTEND } from "../planted/practice-frontend-cases.ts";
import { PRACTICE_APP } from "../planted/right-answers.ts";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { runCodeql } from "./run-codeql.ts";

const SECONDS_FOR_CODEQL = 180;

function resultsOf(reportPath: string) {
  const report: Log = JSON.parse(readFileSync(reportPath, "utf8"));
  return report.runs[0]?.results ?? [];
}

const placeOf = (result: Result) => {
  const location = result.locations?.[0]?.physicalLocation;
  return `${location?.artifactLocation?.uri}:${location?.region?.startLine}`;
};

describe("CodeQL, taught about Hono, on the practice app", () => {
  test(
    "reports /continue and /welcome, with both redirect queries, and misses the other planted redirects",
    () => {
      const folder = temporaryFolder();

      const reportPath = runCodeql(PRACTICE_APP, folder);

      expect(reportPath).toBe(join(folder, "codeql.sarif"));
      expect(existsSync(join(folder, "codeql-database"))).toBe(true);
      expect(
        resultsOf(reportPath)
          .map((result) => `${result.ruleId} ${placeOf(result)}`)
          .sort(),
      ).toEqual([
        "js/client-side-unvalidated-url-redirection src/app.ts:16",
        "js/client-side-unvalidated-url-redirection src/app.ts:18",
        "poker-hardening/server-side-unvalidated-url-redirection src/app.ts:16",
        "poker-hardening/server-side-unvalidated-url-redirection src/app.ts:18",
      ]);
    },
    SECONDS_FOR_CODEQL * 1000,
  );
});

describe("CodeQL, with its own client-side queries and a model of React Router, on the practice frontend", () => {
  test(
    "reports XSS and client-side redirects, including some that are safe",
    () => {
      const reportPath = runCodeql(PRACTICE_FRONTEND, temporaryFolder());

      expect(
        resultsOf(reportPath)
          .map((result) => `${result.ruleId} ${placeOf(result)}`)
          .sort(),
      ).toEqual([
        "js/client-side-unvalidated-url-redirection src/continue-button.tsx:7",
        "js/client-side-unvalidated-url-redirection src/external-link.tsx:5",
        "js/client-side-unvalidated-url-redirection src/return-button.tsx:9",
        "js/xss src/banner.tsx:6",
        "js/xss src/continue-button.tsx:7",
        "js/xss src/external-link.tsx:5",
        "js/xss src/photo-caption.tsx:10",
        "js/xss src/return-button.tsx:9",
        "js/xss src/section-title.tsx:8",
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
