import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Log } from "sarif";
import { describe, expect, test } from "vitest";
import { committedRepository, git } from "../testing/git-repository.ts";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { readDownloadedReport } from "./downloaded-report.ts";

const API_ROUTES = "export const routes = [];";
const OTHER_COMMIT = "0123456789abcdef0123456789abcdef01234567";

function monorepo(): string {
  return committedRepository({
    "packages/api/src/app.ts": API_ROUTES,
    "packages/web/src/page.ts": "export const page = '';",
  });
}

function redirectReportedAt(uri: string, line: number) {
  return {
    message: { text: "Untrusted URL redirection." },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri },
          region: { startLine: line },
        },
      },
    ],
  };
}

function reportFromCi(commit: string | null): string {
  const report: Log = {
    version: "2.1.0",
    runs: [
      {
        tool: { driver: { name: "CodeQL" } },
        ...(commit && {
          versionControlProvenance: [
            {
              repositoryUri: "https://github.com/example/poker-timer",
              revisionId: commit,
            },
          ],
        }),
        results: [
          redirectReportedAt("packages/api/src/app.ts", 12),
          redirectReportedAt("packages/web/src/page.ts", 3),
        ],
      },
    ],
  };
  const path = join(temporaryFolder(), "codeql-report.sarif");
  writeFileSync(path, JSON.stringify(report));
  return path;
}

const reportedRedirects = (report: Log) =>
  report.runs.flatMap((run) =>
    (run.results ?? []).map((result) => {
      const location = result.locations?.[0]?.physicalLocation;
      return `${location?.artifactLocation?.uri}:${location?.region?.startLine}`;
    }),
  );

describe("Reading a CodeQL report from CI for a scanned directory", () => {
  describe("when the report is for the directory's commit, with nothing changed", () => {
    test("keeps only the redirects inside the directory, with paths relative to it", () => {
      const repository = monorepo();
      const report = reportFromCi(git(repository, "rev-parse", "HEAD"));

      expect(
        reportedRedirects(
          readDownloadedReport(report, join(repository, "packages/api")),
        ),
      ).toEqual(["src/app.ts:12"]);
    });

    test("keeps every redirect when the directory is the whole repo", () => {
      const repository = monorepo();
      const report = reportFromCi(git(repository, "rev-parse", "HEAD"));

      expect(
        reportedRedirects(readDownloadedReport(report, repository)),
      ).toEqual(["packages/api/src/app.ts:12", "packages/web/src/page.ts:3"]);
    });
  });

  describe("when the report can't be matched with the directory", () => {
    test("refuses a report that doesn't name a commit, and says where one comes from", () => {
      const repository = monorepo();

      expect(() =>
        readDownloadedReport(reportFromCi(null), repository),
      ).toThrow(
        "The CodeQL report doesn't say which commit it analyzed. Download one made by poker-hardening's CodeQL workflow.",
      );
    });

    test("refuses a report for another commit, and names both commits", () => {
      const repository = monorepo();
      const directoryCommit = git(repository, "rev-parse", "HEAD").slice(0, 7);

      expect(() =>
        readDownloadedReport(reportFromCi(OTHER_COMMIT), repository),
      ).toThrow(
        `The CodeQL report is for commit 0123456, but ${repository} is at ${directoryCommit}. Check out 0123456 to compare with it.`,
      );
    });

    test("refuses it when the directory has uncommitted changes", () => {
      const repository = monorepo();
      const directory = join(repository, "packages/api");
      const report = reportFromCi(git(repository, "rev-parse", "HEAD"));
      writeFileSync(
        join(directory, "src/app.ts"),
        "export const routes = [1];",
      );

      expect(() => readDownloadedReport(report, directory)).toThrow(
        `${directory} has uncommitted changes, so it doesn't match the CodeQL report. Commit or stash them first.`,
      );
    });

    test("refuses it when the directory isn't in git", () => {
      const directory = temporaryFolder({ "src/app.ts": API_ROUTES });

      expect(() =>
        readDownloadedReport(reportFromCi(OTHER_COMMIT), directory),
      ).toThrow(
        `${directory} isn't in a git repository, so it can't be matched with the CodeQL report.`,
      );
    });
  });
});
