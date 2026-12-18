import type { Location, Log, ReportingDescriptor, Result } from "sarif";
import type { Place } from "../extract/place.ts";
import {
  JUDGE_MODEL,
  questionFingerprintOf,
} from "../judge/ask-claude-code.ts";
import type { Evidence } from "../judge/evidence.ts";
import { buildPrompt } from "../judge/prompt.ts";
import type { Judgment, Severity } from "../judge/request-judgment.ts";
import { createFingerprinter } from "./fingerprints.ts";

export interface JudgedCandidate {
  evidence: Evidence;
  judgment: Judgment;
  isReused: boolean;
}

const SARIF_SCHEMA = "https://json.schemastore.org/sarif-2.1.0.json";

const LEVEL_OF_SEVERITY: Record<Severity, Result.level> = {
  critical: "error",
  high: "error",
  medium: "warning",
  low: "note",
};

const RULES: ReportingDescriptor[] = [
  {
    id: "open-redirect",
    shortDescription: {
      text: "A visitor's input decides where the browser is sent",
    },
    helpUri: "https://cwe.mitre.org/data/definitions/601.html",
  },
  {
    id: "xss",
    shortDescription: {
      text: "A visitor's input can make the browser run a script",
    },
    helpUri: "https://cwe.mitre.org/data/definitions/79.html",
  },
];

function locationOf(place: Place): Location {
  return {
    physicalLocation: {
      artifactLocation: { uri: encodeURI(place.file), uriBaseId: "%SRCROOT%" },
      region: {
        startLine: place.startLine,
        startColumn: place.startColumn,
        endLine: place.endLine,
        endColumn: place.endColumn,
      },
    },
  };
}

function describeJudgment(
  judgment: Judgment,
): Pick<Result, "kind" | "level" | "message" | "properties"> {
  switch (judgment.outcome) {
    case "finding":
      return {
        kind: "fail",
        level: LEVEL_OF_SEVERITY[judgment.severity],
        message: { text: judgment.reasoning },
        properties: { severity: judgment.severity },
      };
    case "cleared":
      return {
        kind: "pass",
        level: "none",
        message: { text: judgment.reasoning },
        ...(judgment.suggestedSanitizer && {
          properties: { suggestedSanitizer: judgment.suggestedSanitizer },
        }),
      };
    case "unjudged":
      return {
        kind: "open",
        level: "none",
        message: { text: `Not judged: ${judgment.reason}` },
      };
  }
}

function resultFor(
  { evidence, judgment, isReused }: JudgedCandidate,
  fingerprint: string,
): Result {
  const steps = evidence.steps.map(({ place, text }) => ({
    location: { ...locationOf(place), message: { text } },
  }));
  const { properties, ...described } = describeJudgment(judgment);
  return {
    ruleId: evidence.candidate.kind,
    ...described,
    properties: {
      ...properties,
      questionFingerprint: questionFingerprintOf(buildPrompt(evidence)),
      ...(isReused && { verdictReused: true }),
    },
    locations: [locationOf(evidence.candidate.sink)],
    partialFingerprints: { "codeOnPath/v1": fingerprint },
    codeFlows: [{ threadFlows: [{ locations: steps }] }],
  };
}

export function sarifReport(judged: JudgedCandidate[]): Log {
  const fingerprintOf = createFingerprinter();
  return {
    $schema: SARIF_SCHEMA,
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: { name: "poker-hardening", rules: RULES },
        },
        columnKind: "utf16CodeUnits",
        properties: { judgeModel: JUDGE_MODEL },
        results: judged.map((candidate) =>
          resultFor(candidate, fingerprintOf(candidate.evidence)),
        ),
      },
    ],
  };
}
