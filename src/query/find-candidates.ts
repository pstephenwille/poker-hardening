import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Place } from "../extract/place.ts";
import { SINK_KINDS, type SinkKind } from "../extract/roles.ts";
import { readRows } from "./read-rows.ts";
import { runSouffle } from "./run-souffle.ts";

export interface Candidate {
  kind: SinkKind;
  source: Place;
  sink: Place;
  path: Place[];
}

interface Step {
  from: string;
  to: string;
}

const TAINT_RULE = fileURLToPath(
  new URL("../../rules/taint.dl", import.meta.url),
);

function readPlaces(factsFolder: string): Map<string, Place> {
  const rows = readRows(join(factsFolder, "node.facts"));
  return new Map(
    rows.map(([id = "", file = "", ...position]) => {
      const [startLine = 0, startColumn = 0, endLine = 0, endColumn = 0] =
        position.map(Number);
      return [id, { id, file, startLine, startColumn, endLine, endColumn }];
    }),
  );
}

function shortestPath(source: string, sink: string, steps: Step[]): string[] {
  const cameFrom = new Map<string, string | undefined>([[source, undefined]]);
  for (const place of cameFrom.keys()) {
    for (const step of steps) {
      if (step.from === place && !cameFrom.has(step.to)) {
        cameFrom.set(step.to, place);
      }
    }
  }
  const path: string[] = [];
  for (
    let place: string | undefined = sink;
    place !== undefined;
    place = cameFrom.get(place)
  ) {
    path.unshift(place);
  }
  return path;
}

function sinkKindNamed(name: string): SinkKind {
  const kind = SINK_KINDS.find((known) => known === name);
  if (!kind) {
    throw new Error(`The rule found a candidate of an unknown kind: ${name}`);
  }
  return kind;
}

function byPosition(left: Candidate, right: Candidate): number {
  return (
    left.sink.file.localeCompare(right.sink.file) ||
    left.sink.startLine - right.sink.startLine ||
    left.sink.startColumn - right.sink.startColumn ||
    left.source.id.localeCompare(right.source.id) ||
    left.kind.localeCompare(right.kind)
  );
}

export function findCandidates(
  factsFolder: string,
  outputFolder: string,
): Candidate[] {
  runSouffle({ rulePath: TAINT_RULE, factsFolder, outputFolder });

  const places = readPlaces(factsFolder);
  const placeNamed = (id: string): Place => {
    const place = places.get(id);
    if (!place) {
      throw new Error(`node.facts does not list the place ${id}`);
    }
    return place;
  };
  const stepRows = readRows(join(outputFolder, "candidateStep.csv"));

  return readRows(join(outputFolder, "candidate.csv"))
    .map(([source = "", sink = "", kind = ""]): Candidate => {
      const steps = stepRows
        .filter(
          ([rowSource, rowSink, rowKind]) =>
            rowSource === source && rowSink === sink && rowKind === kind,
        )
        .map(([, , , from = "", to = ""]) => ({ from, to }));
      return {
        kind: sinkKindNamed(kind),
        source: placeNamed(source),
        sink: placeNamed(sink),
        path: shortestPath(source, sink, steps).map(placeNamed),
      };
    })
    .sort(byPosition);
}
