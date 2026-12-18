import { readFileSync } from "node:fs";
import { join } from "node:path";
import planted from "../../practice-frontend/planted.json" with {
  type: "json",
};
import type { Place } from "../extract/place.ts";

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
