import { join } from "node:path";
import { extractFacts } from "../extract/extract-facts.ts";
import { loadCodebase } from "../extract/load-codebase.ts";
import { collectEvidence, type Evidence } from "../judge/evidence.ts";
import { PRACTICE_APP, routeOf } from "../planted/right-answers.ts";
import { type Candidate, findCandidates } from "../query/find-candidates.ts";
import { temporaryFolder } from "./temporary-folder.ts";

export function practiceAppCandidates(): Candidate[] {
  const folder = temporaryFolder();
  const factsFolder = join(folder, "facts");
  extractFacts(loadCodebase(PRACTICE_APP), PRACTICE_APP, factsFolder);
  return findCandidates(factsFolder, join(folder, "query"));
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
