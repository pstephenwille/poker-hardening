import { readFileSync } from "node:fs";
import { join } from "node:path";
import planted from "../../practice-app/planted.json" with { type: "json" };
import { extractFacts } from "../extract/extract-facts.ts";
import { loadCodebase } from "../extract/load-codebase.ts";
import { collectEvidence, type Evidence } from "../judge/evidence.ts";
import { type Candidate, findCandidates } from "../query/find-candidates.ts";
import { temporaryFolder } from "./temporary-folder.ts";

export const PRACTICE_APP = "practice-app";

export function practiceAppCandidates(): Candidate[] {
  const folder = temporaryFolder();
  const factsFolder = join(folder, "facts");
  extractFacts(loadCodebase(PRACTICE_APP), PRACTICE_APP, factsFolder);
  return findCandidates(factsFolder, join(folder, "query"));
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

export function practiceAppEvidence(route: string): Evidence {
  const candidate = practiceAppCandidates().find(
    (found) => routeOf(found) === route,
  );
  if (!candidate) {
    throw new Error(`${route} has no candidate`);
  }
  return collectEvidence(candidate, loadCodebase(PRACTICE_APP), PRACTICE_APP);
}
