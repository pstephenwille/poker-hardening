import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import type { Evidence } from "../judge/evidence.ts";
import type { Judgment } from "../judge/request-judgment.ts";
import type { JudgedCandidate } from "../report/sarif-report.ts";
import { practiceFrontendEvidence } from "../testing/practice-frontend.ts";
import {
  compareFrontendWithRightAnswers,
  componentOf,
  PLANTED_IN_FRONTEND,
  PRACTICE_FRONTEND,
} from "./practice-frontend-cases.ts";

const declaredComponents = () =>
  readdirSync(join(PRACTICE_FRONTEND, "src"))
    .flatMap((name) =>
      [
        ...readFileSync(join(PRACTICE_FRONTEND, "src", name), "utf8").matchAll(
          /^export function (\w+)/gm,
        ),
      ].map((match) => match[1]),
    )
    .sort();

describe("The cases planted in the practice frontend", () => {
  test("each names a component that the practice frontend declares", () => {
    const components = PLANTED_IN_FRONTEND.map(({ component }) => component);

    expect(declaredComponents()).toEqual(expect.arrayContaining(components));
  });

  test("each component has at most one right answer for each kind", () => {
    const cases = PLANTED_IN_FRONTEND.map(
      ({ component, kind }) => `${component} ${kind}`,
    );

    expect(new Set(cases).size).toBe(cases.length);
  });

  test("they cover findings, cleared look-alikes and code that isn't a candidate, for both kinds", () => {
    const answers = new Set(
      PLANTED_IN_FRONTEND.map(({ kind, answer }) => `${kind} ${answer}`),
    );

    expect([...answers].sort()).toEqual([
      "open-redirect cleared",
      "open-redirect finding",
      "open-redirect no candidate",
      "xss cleared",
      "xss finding",
      "xss no candidate",
    ]);
  });
});

const finding: Judgment = {
  outcome: "finding",
  severity: "medium",
  reasoning: "",
};
const cleared: Judgment = {
  outcome: "cleared",
  reasoning: "",
  suggestedSanitizer: null,
};

const caseOf = ({ candidate }: Evidence) =>
  `${componentOf(candidate.source)} (${candidate.kind})`;

function rightAnswerFor(evidence: Evidence): string | undefined {
  return PLANTED_IN_FRONTEND.find(
    ({ component, kind }) => `${component} (${kind})` === caseOf(evidence),
  )?.answer;
}

function judgedAsPlanted(evidence: Evidence): JudgedCandidate {
  const judgment = rightAnswerFor(evidence) === "finding" ? finding : cleared;
  return { evidence, judgment, isReused: false };
}

const casesWithWrongAnswers = (judged: JudgedCandidate[]) =>
  compareFrontendWithRightAnswers(judged)
    .filter(({ rightAnswer, scanAnswer }) => rightAnswer !== scanAnswer)
    .map(({ plantedCase }) => plantedCase);

describe("Comparing a scan of the practice frontend with the right answers", () => {
  test("lists every planted case, including those that should have no candidate", () => {
    const cases = compareFrontendWithRightAnswers([]).map(
      ({ plantedCase }) => plantedCase,
    );

    expect(cases).toEqual(
      PLANTED_IN_FRONTEND.map(
        ({ component, kind }) => `${component} (${kind})`,
      ),
    );
  });

  test("a fully correct scan has no wrong answers", () => {
    const judged = practiceFrontendEvidence().map(judgedAsPlanted);

    expect(casesWithWrongAnswers(judged)).toEqual([]);
  });

  test("a case is wrong when any of its candidates is judged wrongly", () => {
    const judged = practiceFrontendEvidence().map((evidence) =>
      caseOf(evidence) === "ReturnButton (xss)"
        ? { evidence, judgment: finding, isReused: false }
        : judgedAsPlanted(evidence),
    );

    expect(casesWithWrongAnswers(judged)).toEqual(["ReturnButton (xss)"]);
  });

  test("a vulnerability that was never reported is a wrong answer", () => {
    const judged = practiceFrontendEvidence()
      .filter((evidence) => caseOf(evidence) !== "ProfileBio (xss)")
      .map(judgedAsPlanted);

    expect(casesWithWrongAnswers(judged)).toEqual(["ProfileBio (xss)"]);
  });
});
