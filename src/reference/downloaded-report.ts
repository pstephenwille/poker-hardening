import { readFileSync } from "node:fs";
import type { Log, Result } from "sarif";
import { commitOf, pathWithinRepository } from "../commit-of.ts";

const SHORT_SHA_LENGTH = 7;
const shortSha = (sha: string) => sha.slice(0, SHORT_SHA_LENGTH);

function analyzedCommit(report: Log): string {
  const commit = report.runs[0]?.versionControlProvenance?.[0]?.revisionId;
  if (!commit) {
    throw new Error(
      "The CodeQL report doesn't say which commit it analyzed. Download one made by poker-hardening's CodeQL workflow.",
    );
  }
  return commit;
}

/** Line numbers only match when both analyzers saw the same code. */
function checkSameCode(directory: string, analyzed: string): void {
  const commit = commitOf(directory);
  if (!commit) {
    throw new Error(
      `${directory} isn't in a git repository, so it can't be matched with the CodeQL report.`,
    );
  }
  if (commit.sha !== analyzed) {
    throw new Error(
      `The CodeQL report is for commit ${shortSha(analyzed)}, but ${directory} is at ${shortSha(commit.sha)}. Check out ${shortSha(analyzed)} to compare with it.`,
    );
  }
  if (commit.hasUncommittedChanges) {
    throw new Error(
      `${directory} has uncommitted changes, so it doesn't match the CodeQL report. Commit or stash them first.`,
    );
  }
}

function resultInFolder(result: Result, folder: string): Result[] {
  const [location, ...otherLocations] = result.locations ?? [];
  const uri = location?.physicalLocation?.artifactLocation?.uri;
  if (!location?.physicalLocation || !uri?.startsWith(folder)) {
    return [];
  }
  const relativeLocation = {
    ...location,
    physicalLocation: {
      ...location.physicalLocation,
      artifactLocation: {
        ...location.physicalLocation.artifactLocation,
        uri: uri.slice(folder.length),
      },
    },
  };
  return [{ ...result, locations: [relativeLocation, ...otherLocations] }];
}

/** CI analyzes the whole repo, so the report's paths start at the repo root, not at the scanned directory. */
export function readDownloadedReport(
  reportPath: string,
  directory: string,
): Log {
  const report: Log = JSON.parse(readFileSync(reportPath, "utf8"));
  checkSameCode(directory, analyzedCommit(report));
  const folder = pathWithinRepository(directory);
  return {
    ...report,
    runs: report.runs.map((run) => ({
      ...run,
      results: (run.results ?? []).flatMap((result) =>
        resultInFolder(result, folder),
      ),
    })),
  };
}
