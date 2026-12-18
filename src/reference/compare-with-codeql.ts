import type { Log } from "sarif";
import type { SinkKind } from "../extract/roles.ts";
import type { Judgment } from "../judge/request-judgment.ts";
import type { Candidate } from "../query/find-candidates.ts";
import type { JudgedCandidate } from "../report/sarif-report.ts";

type ScannerAnswer = Judgment["outcome"] | "no candidate";

export interface ComparedSink {
  file: string;
  line: number;
  kind: SinkKind;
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

const KIND_OF_CODEQL_RULE: Record<string, SinkKind> = {
  "poker-hardening/server-side-unvalidated-url-redirection": "open-redirect",
  "js/client-side-unvalidated-url-redirection": "open-redirect",
  "js/xss": "xss",
};

interface Sink {
  file: string;
  line: number;
  kind: SinkKind;
}

const keyOf = ({ file, line, kind }: Sink) => `${file}:${line}:${kind}`;

function kindOfCodeqlRule(ruleId: string | undefined): SinkKind {
  const kind = ruleId ? KIND_OF_CODEQL_RULE[ruleId] : undefined;
  if (!kind) {
    throw new Error(`CodeQL's rule ${ruleId} has no kind in the comparison`);
  }
  return kind;
}

const sinkOf = ({ sink, kind }: Candidate): Sink => ({
  file: sink.file,
  line: sink.startLine,
  kind,
});

const scannerSinks = (judged: JudgedCandidate[]): Sink[] =>
  judged.map(({ evidence }) => sinkOf(evidence.candidate));

/** Several candidates can end at one sink, and the most serious answer stands for them all. */
function scannerAnswers(judged: JudgedCandidate[]): Map<string, ScannerAnswer> {
  const answers = new Map<string, ScannerAnswer>();
  for (const { evidence, judgment } of judged) {
    const key = keyOf(sinkOf(evidence.candidate));
    const earlier = answers.get(key) ?? "no candidate";
    if (PRIORITY_OF_ANSWER[judgment.outcome] > PRIORITY_OF_ANSWER[earlier]) {
      answers.set(key, judgment.outcome);
    }
  }
  return answers;
}

function codeqlSinks(codeqlReport: Log): Sink[] {
  const results = codeqlReport.runs.flatMap((run) => run.results ?? []);
  return results.flatMap((result) => {
    const location = result.locations?.[0]?.physicalLocation;
    const file = location?.artifactLocation?.uri;
    const line = location?.region?.startLine;
    return file && line
      ? [{ file, line, kind: kindOfCodeqlRule(result.ruleId) }]
      : [];
  });
}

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

const byPosition = (first: Sink, second: Sink) =>
  first.file.localeCompare(second.file) ||
  first.line - second.line ||
  first.kind.localeCompare(second.kind);

/** Only a finding counts as reported by the scanner. Results are matched by the sink's file, line and kind. */
export function compareWithCodeql(
  judged: JudgedCandidate[],
  codeqlReport: Log,
): ComparedSink[] {
  const answers = scannerAnswers(judged);
  const reported = codeqlSinks(codeqlReport);
  const reportedByCodeql = new Set(reported.map(keyOf));
  const sinks = new Map(
    [...scannerSinks(judged), ...reported].map((sink) => [keyOf(sink), sink]),
  );
  return [...sinks.values()].sort(byPosition).map((sink) => {
    const scanner = answers.get(keyOf(sink)) ?? "no candidate";
    const isReportedByCodeql = reportedByCodeql.has(keyOf(sink));
    return {
      ...sink,
      scanner,
      codeql: isReportedByCodeql ? "reported" : "not reported",
      whoReports: whoReports(scanner, isReportedByCodeql),
    } satisfies ComparedSink;
  });
}
