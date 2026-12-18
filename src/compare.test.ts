import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compare } from "./compare.ts";
import { PRACTICE_APP } from "./planted/right-answers.ts";
import {
  claudeThatAnswers,
  JUDGED_A_FINDING,
} from "./testing/claude-stand-in.ts";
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
