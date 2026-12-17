import { readFileSync } from "node:fs";
import { join } from "node:path";
import planted from "../../practice-app/planted.json" with { type: "json" };
import type { Candidate } from "../query/find-candidates.ts";
import type { JudgedCandidate } from "../report/sarif-report.ts";

export const PRACTICE_APP = "practice-app";

const NO_CANDIDATE = "no candidate";

export interface RouteComparison {
  route: string;
  rightAnswer: string;
  scanAnswer: string;
}

const ROUTE = /\.get\("([^"]+)"/;

/** Routes are matched by the nearest `.get("...")` at or above the redirect. */
export function routeOf(candidate: Candidate): string | undefined {
  return readFileSync(join(PRACTICE_APP, candidate.sink.file), "utf8")
    .split("\n")
    .slice(0, candidate.sink.startLine)
    .findLast((line) => ROUTE.test(line))
    ?.match(ROUTE)?.[1];
}

export function routesAnswered(...answers: string[]): string[] {
  return planted
    .filter((route) => answers.includes(route.answer))
    .map((route) => route.route);
}

export function compareWithRightAnswers(
  judged: JudgedCandidate[],
): RouteComparison[] {
  const outcomes = new Map(
    judged.map(({ evidence, judgment }) => [
      routeOf(evidence.candidate),
      judgment.outcome,
    ]),
  );
  return planted.map(({ route, answer }) => ({
    route,
    rightAnswer: answer,
    scanAnswer: outcomes.get(route) ?? NO_CANDIDATE,
  }));
}
