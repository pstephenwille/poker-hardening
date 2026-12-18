import type { Log } from "sarif";
import type { Judgment } from "../judge/request-judgment.ts";
import type { JudgedCandidate } from "../report/sarif-report.ts";

type ScannerAnswer = Judgment["outcome"] | "no candidate";

export interface ComparedRedirect {
  file: string;
  line: number;
  scanner: ScannerAnswer;
  codeql: "reported" | "not reported";
  whoReports: "both" | "scanner" | "codeql" | "neither";
}

const PRIORITY_OF_ANSWER: Record<ScannerAnswer, number> = {
  finding: 3,
  unjudged: 2,
  cleared: 1,
  "no candidate": 0,
};

const keyOf = (file: string, line: number) => `${file}:${line}`;

/** Several candidates can end at one redirect, and the most serious answer stands for them all. */
function scannerAnswers(judged: JudgedCandidate[]): Map<string, ScannerAnswer> {
  const answers = new Map<string, ScannerAnswer>();
  for (const { evidence, judgment } of judged) {
    const { file, startLine } = evidence.candidate.sink;
    const key = keyOf(file, startLine);
    const earlier = answers.get(key) ?? "no candidate";
    if (PRIORITY_OF_ANSWER[judgment.outcome] > PRIORITY_OF_ANSWER[earlier]) {
      answers.set(key, judgment.outcome);
    }
  }
  return answers;
}

interface Redirect {
  file: string;
  line: number;
}

function codeqlRedirects(codeqlReport: Log): Redirect[] {
  const results = codeqlReport.runs.flatMap((run) => run.results ?? []);
  return results.flatMap((result) => {
    const location = result.locations?.[0]?.physicalLocation;
    const file = location?.artifactLocation?.uri;
    const line = location?.region?.startLine;
    return file && line ? [{ file, line }] : [];
  });
}

const scannerRedirects = (judged: JudgedCandidate[]): Redirect[] =>
  judged.map(({ evidence }) => ({
    file: evidence.candidate.sink.file,
    line: evidence.candidate.sink.startLine,
  }));

function whoReports(scanner: ScannerAnswer, isReportedByCodeql: boolean) {
  const isReportedByScanner = scanner === "finding";
  if (isReportedByScanner && isReportedByCodeql) {
    return "both";
  }
  if (isReportedByScanner) {
    return "scanner";
  }
  return isReportedByCodeql ? "codeql" : "neither";
}

/** Only a finding counts as reported by the scanner. Results are matched by the redirect's file and line. */
export function compareWithCodeql(
  judged: JudgedCandidate[],
  codeqlReport: Log,
): ComparedRedirect[] {
  const answers = scannerAnswers(judged);
  const reported = codeqlRedirects(codeqlReport);
  const reportedByCodeql = new Set(
    reported.map(({ file, line }) => keyOf(file, line)),
  );
  const redirects = new Map(
    [...scannerRedirects(judged), ...reported].map((redirect) => [
      keyOf(redirect.file, redirect.line),
      redirect,
    ]),
  );
  return [...redirects]
    .map(([key, { file, line }]) => {
      const scanner = answers.get(key) ?? "no candidate";
      const isReportedByCodeql = reportedByCodeql.has(key);
      return {
        file,
        line,
        scanner,
        codeql: isReportedByCodeql ? "reported" : "not reported",
        whoReports: whoReports(scanner, isReportedByCodeql),
      } satisfies ComparedRedirect;
    })
    .sort((first, second) =>
      first.file === second.file
        ? first.line - second.line
        : first.file.localeCompare(second.file),
    );
}
