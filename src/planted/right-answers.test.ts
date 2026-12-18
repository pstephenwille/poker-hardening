import { describe, expect, test } from "vitest";
import type { Judgment } from "../judge/request-judgment.ts";
import type { JudgedCandidate } from "../report/sarif-report.ts";
import { practiceAppEvidence } from "../testing/practice-app.ts";
import { compareWithRightAnswers, routesAnswered } from "./right-answers.ts";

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
const unjudged: Judgment = { outcome: "unjudged", reason: "" };

const judge = (route: string, judgment: Judgment): JudgedCandidate => ({
  evidence: practiceAppEvidence(route),
  judgment,
  isReused: false,
});

const routesWithWrongAnswers = (judged: JudgedCandidate[]) =>
  compareWithRightAnswers(judged)
    .filter(({ rightAnswer, scanAnswer }) => rightAnswer !== scanAnswer)
    .map(({ route }) => route);

const allRight = () => [
  ...routesAnswered("finding").map((route) => judge(route, finding)),
  ...routesAnswered("cleared").map((route) => judge(route, cleared)),
];

describe("Comparing a scan of the practice app with the right answers", () => {
  test("lists every route, including those that should have no candidate", () => {
    const routes = compareWithRightAnswers(allRight()).map(
      ({ route }) => route,
    );

    expect(routes).toEqual(
      routesAnswered("finding", "cleared", "no candidate"),
    );
  });

  test("a fully correct scan has no wrong answers", () => {
    expect(routesWithWrongAnswers(allRight())).toEqual([]);
  });

  test("a vulnerability that was cleared is a wrong answer", () => {
    const others = allRight().slice(1);

    expect(
      routesWithWrongAnswers([judge("/continue", cleared), ...others]),
    ).toEqual(["/continue"]);
  });

  test("an unjudged candidate is a wrong answer", () => {
    const others = allRight().slice(1);

    expect(
      routesWithWrongAnswers([judge("/continue", unjudged), ...others]),
    ).toEqual(["/continue"]);
  });

  test("a vulnerability that was never reported is a wrong answer", () => {
    expect(routesWithWrongAnswers(allRight().slice(1))).toEqual(["/continue"]);
  });
});
