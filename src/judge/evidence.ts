import type { Project } from "ts-morph";
import { type Excerpt, excerptsAlong, textAt } from "../extract/excerpts.ts";
import type { Place } from "../extract/place.ts";
import type { Candidate } from "../query/find-candidates.ts";

interface PathStep {
  place: Place;
  text: string;
}

/** Everything the later stages need to know about a candidate, as plain data. */
export interface Evidence {
  candidate: Candidate;
  steps: PathStep[];
  excerpts: Excerpt[];
}

export function collectEvidence(
  candidate: Candidate,
  codebase: Project,
  root: string,
): Evidence {
  return {
    candidate,
    steps: candidate.path.map((place) => ({
      place,
      text: textAt(place, codebase, root),
    })),
    excerpts: excerptsAlong(candidate.path, codebase, root),
  };
}
