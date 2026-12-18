import { readFileSync } from "node:fs";
import { join } from "node:path";
import planted from "../../practice-frontend/planted.json" with {
  type: "json",
};
import type { Place } from "../extract/place.ts";
import type { Judgment } from "../judge/request-judgment.ts";
import type { JudgedCandidate } from "../report/sarif-report.ts";

export const PRACTICE_FRONTEND = "practice-frontend";

export const PLANTED_IN_FRONTEND = planted;

const COMPONENT = /^export function (\w+)/;

/** A case is named by the component that reads the visitor's input, because the sink can be in a component that several share. */
export function componentOf(source: Place): string | undefined {
  return readFileSync(join(PRACTICE_FRONTEND, source.file), "utf8")
    .split("\n")
    .slice(0, source.startLine)
    .findLast((line) => COMPONENT.test(line))
    ?.match(COMPONENT)?.[1];
}

export interface CaseComparison {
  plantedCase: string;
  rightAnswer: string;
  scanAnswer: string;
}

const NO_CANDIDATE = "no candidate";

const SERIOUSNESS: Record<Judgment["outcome"], number> = {
  finding: 3,
  unjudged: 2,
  cleared: 1,
};

const caseName = (component: string | undefined, kind: string) =>
  `${component} (${kind})`;

/** A case can have several candidates, for example one per source, and its most serious answer stands. */
export function compareFrontendWithRightAnswers(
  judged: JudgedCandidate[],
): CaseComparison[] {
  const outcomes = new Map<string, Judgment["outcome"]>();
  for (const { evidence, judgment } of judged) {
    const { source, kind } = evidence.candidate;
    const plantedCase = caseName(componentOf(source), kind);
    const earlier = outcomes.get(plantedCase);
    if (!earlier || SERIOUSNESS[judgment.outcome] > SERIOUSNESS[earlier]) {
      outcomes.set(plantedCase, judgment.outcome);
    }
  }
  return PLANTED_IN_FRONTEND.map(({ component, kind, answer }) => {
    const plantedCase = caseName(component, kind);
    return {
      plantedCase,
      rightAnswer: answer,
      scanAnswer: outcomes.get(plantedCase) ?? NO_CANDIDATE,
    };
  });
}
