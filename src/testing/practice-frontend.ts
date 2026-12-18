import { join } from "node:path";
import { extractFacts } from "../extract/extract-facts.ts";
import { loadCodebase } from "../extract/load-codebase.ts";
import { collectEvidence, type Evidence } from "../judge/evidence.ts";
import { PRACTICE_FRONTEND } from "../planted/practice-frontend-cases.ts";
import { type Candidate, findCandidates } from "../query/find-candidates.ts";
import { temporaryFolder } from "./temporary-folder.ts";

export function practiceFrontendCandidates(): Candidate[] {
  const folder = temporaryFolder();
  const factsFolder = join(folder, "facts");
  extractFacts(loadCodebase(PRACTICE_FRONTEND), PRACTICE_FRONTEND, factsFolder);
  return findCandidates(factsFolder, join(folder, "query"));
}

export function practiceFrontendEvidence(): Evidence[] {
  const codebase = loadCodebase(PRACTICE_FRONTEND);
  return practiceFrontendCandidates().map((candidate) =>
    collectEvidence(candidate, codebase, PRACTICE_FRONTEND),
  );
}
