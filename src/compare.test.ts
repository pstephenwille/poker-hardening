import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compare } from "./compare.ts";
import { PRACTICE_FRONTEND } from "./planted/practice-frontend-cases.ts";
import { PRACTICE_APP } from "./planted/right-answers.ts";
import {
  claudeThatAnswers,
  JUDGED_A_FINDING,
} from "./testing/claude-stand-in.ts";
import { git } from "./testing/git-repository.ts";
import { temporaryFolder } from "./testing/temporary-folder.ts";
import { testDatabase } from "./testing/test-database.ts";

const SECONDS_FOR_CODEQL = 180;

describe("Comparing the practice app with CodeQL", () => {
  test(
    "lists each redirect with both answers, and keeps both reports and the comparison together",
    async () => {
      const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);

      const { comparison, comparisonPath, scanResult, codeqlReportPath } =
        await compare({
          directory: PRACTICE_APP,
          askClaude,
          database: await testDatabase(),
          runsFolder: temporaryFolder(),
        });

      expect(
        comparison.map(({ line, whoReports }) => `${line} ${whoReports}`),
      ).toEqual([
        "16 both",
        "18 both",
        "21 scanner",
        "25 scanner",
        "37 scanner",
      ]);
      expect(readdirSync(scanResult.folder)).toEqual(
        expect.arrayContaining([
          "report.sarif",
          "codeql.sarif",
          "comparison.json",
        ]),
      );
      expect(codeqlReportPath).toBe(join(scanResult.folder, "codeql.sarif"));
      expect(JSON.parse(readFileSync(comparisonPath, "utf8"))).toEqual(
        comparison,
      );
    },
    SECONDS_FOR_CODEQL * 1000,
  );
});

describe("Comparing the practice frontend with CodeQL", () => {
  test(
    "lists a navigation once for each kind, and the link that only CodeQL reports",
    async () => {
      const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);

      const { comparison } = await compare({
        directory: PRACTICE_FRONTEND,
        askClaude,
        database: await testDatabase(),
        runsFolder: temporaryFolder(),
      });

      const rowsIn = (file: string) =>
        comparison
          .filter((row) => row.file === file)
          .map(({ line, kind, whoReports }) => `${line} ${kind} ${whoReports}`);
      expect(rowsIn("src/continue-button.tsx")).toEqual([
        "7 open-redirect both",
        "7 xss both",
      ]);
      expect(rowsIn("src/external-link.tsx")).toEqual([
        "5 open-redirect codeql",
        "5 xss codeql",
      ]);
    },
    SECONDS_FOR_CODEQL * 1000,
  );
});

describe("When CodeQL isn't installed", () => {
  test("the comparison stops before scanning, and says how to install it", async () => {
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);
    const runsFolder = temporaryFolder();

    await expect(
      compare({
        directory: PRACTICE_APP,
        askClaude,
        database: await testDatabase(),
        runsFolder,
        codeqlCommand: "codeql-that-is-not-installed",
      }),
    ).rejects.toThrow("CodeQL is not installed. Run scripts/install-codeql.sh");
    expect(prompts).toEqual([]);
    expect(existsSync(runsFolder) && readdirSync(runsFolder)).toEqual([]);
  });
});

const OTHER_COMMIT = "0123456789abcdef0123456789abcdef01234567";

/** CI analyzes the whole repo, so its paths start at the repo root. */
function reportFromCi(commit: string, ...lines: number[]): string {
  const results = lines.map((line) => ({
    ruleId: "poker-hardening/server-side-unvalidated-url-redirection",
    message: { text: "Untrusted URL redirection." },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: `${PRACTICE_APP}/src/app.ts` },
          region: { startLine: line },
        },
      },
    ],
  }));
  const report = {
    version: "2.1.0",
    runs: [
      {
        tool: { driver: { name: "CodeQL" } },
        versionControlProvenance: [
          {
            repositoryUri: "https://github.com/pstephenwille/poker-hardening",
            revisionId: commit,
          },
        ],
        results,
      },
    ],
  };
  const path = join(temporaryFolder(), "codeql-report.sarif");
  writeFileSync(path, JSON.stringify(report));
  return path;
}

describe("Comparing the practice app with a CodeQL report downloaded from CI", () => {
  test("uses the report instead of running CodeQL, and keeps a copy beside the scanner's report", async () => {
    const { askClaude } = claudeThatAnswers(JUDGED_A_FINDING);
    const codeqlReport = reportFromCi(git(".", "rev-parse", "HEAD"), 16, 18);

    const { comparison, codeqlReportPath, scanResult } = await compare({
      directory: PRACTICE_APP,
      askClaude,
      database: await testDatabase(),
      runsFolder: temporaryFolder(),
      codeqlReport,
      codeqlCommand: "codeql-that-is-not-installed",
    });

    expect(
      comparison.map(({ line, whoReports }) => `${line} ${whoReports}`),
    ).toEqual(["16 both", "18 both", "21 scanner", "25 scanner", "37 scanner"]);
    expect(codeqlReportPath).toBe(join(scanResult.folder, "codeql.sarif"));
    expect(readFileSync(codeqlReportPath, "utf8")).toBe(
      readFileSync(codeqlReport, "utf8"),
    );
  });

  test("stops before scanning when the report is for another commit", async () => {
    const { askClaude, prompts } = claudeThatAnswers(JUDGED_A_FINDING);
    const runsFolder = temporaryFolder();

    await expect(
      compare({
        directory: PRACTICE_APP,
        askClaude,
        database: await testDatabase(),
        runsFolder,
        codeqlReport: reportFromCi(OTHER_COMMIT, 16),
      }),
    ).rejects.toThrow("The CodeQL report is for commit 0123456");
    expect(prompts).toEqual([]);
    expect(existsSync(runsFolder) && readdirSync(runsFolder)).toEqual([]);
  });
});
