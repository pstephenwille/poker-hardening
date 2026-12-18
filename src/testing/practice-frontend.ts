import { join } from "node:path";
import { extractFacts } from "../extract/extract-facts.ts";
import { loadCodebase } from "../extract/load-codebase.ts";
import { PRACTICE_FRONTEND } from "../planted/practice-frontend-cases.ts";
import { type Candidate, findCandidates } from "../query/find-candidates.ts";
import { temporaryFolder } from "./temporary-folder.ts";

export function practiceFrontendCandidates(): Candidate[] {
  const folder = temporaryFolder();
  const factsFolder = join(folder, "facts");
  extractFacts(loadCodebase(PRACTICE_FRONTEND), PRACTICE_FRONTEND, factsFolder);
  return findCandidates(factsFolder, join(folder, "query"));
}
