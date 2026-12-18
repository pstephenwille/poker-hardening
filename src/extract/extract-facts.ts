import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Node, Project } from "ts-morph";
import { findCookieReads, findCookieWrites } from "./cookies.ts";
import type { CallStep } from "./flow.ts";
import { findFlowsBetweenFunctions } from "./flow-between-functions.ts";
import { findFlowsIntoComponents } from "./flow-into-components.ts";
import { findFlowsWithinFunctions } from "./flow-within-functions.ts";
import { placeOf } from "./place.ts";
import {
  findSanitizedResults,
  type RecognizedSanitizer,
} from "./recognized-sanitizers.ts";
import { findSinks, findSources } from "./roles.ts";

type Row = (string | number)[];

function writeRelation(folder: string, relation: string, rows: Row[]): void {
  const lines = new Set(rows.map((row) => `${row.join("\t")}\n`));
  writeFileSync(join(folder, `${relation}.facts`), [...lines].join(""));
}

export function extractFacts(
  codebase: Project,
  root: string,
  folder: string,
  recognized: RecognizedSanitizer[] = [],
): void {
  const files = codebase
    .getSourceFiles()
    .filter((file) => !file.isDeclarationFile() && !file.isInNodeModules());
  const flows = files.flatMap((file) => [
    ...findFlowsWithinFunctions(file),
    ...findFlowsBetweenFunctions(file),
    ...findFlowsIntoComponents(file),
  ]);
  const sources = files.flatMap(findSources);
  const sinks = files.flatMap(findSinks);
  const cookieWrites = files.flatMap(findCookieWrites);
  const cookieReads = files.flatMap(findCookieReads);
  const sanitizedResults = files.flatMap((file) =>
    findSanitizedResults(file, recognized),
  );

  const places = [
    ...flows.flatMap((flow) => [
      flow.from,
      flow.to,
      ...(flow.call ? [flow.call.site] : []),
    ]),
    ...sources,
    ...sinks.map((sink) => sink.node),
    ...cookieWrites.map((write) => write.node),
    ...cookieReads.map((read) => read.node),
    ...sanitizedResults.map((result) => result.call),
  ].map((node) => placeOf(node, root));
  const placeId = (node: Node) => placeOf(node, root).id;

  mkdirSync(folder, { recursive: true });
  writeRelation(
    folder,
    "node",
    places.map((place) => [
      place.id,
      place.file,
      place.startLine,
      place.startColumn,
      place.endLine,
      place.endColumn,
    ]),
  );
  const callRows = (direction: CallStep["direction"]) =>
    flows.flatMap(({ from, to, call }) =>
      call?.direction === direction
        ? [[placeId(call.site), placeId(from), placeId(to)]]
        : [],
    );
  writeRelation(
    folder,
    "flow",
    flows
      .filter((flow) => !flow.call)
      .map((flow) => [placeId(flow.from), placeId(flow.to)]),
  );
  writeRelation(folder, "callArgument", callRows("into"));
  writeRelation(folder, "callResult", callRows("out of"));
  writeRelation(
    folder,
    "source",
    sources.map((source) => [placeId(source)]),
  );
  writeRelation(
    folder,
    "sink",
    sinks.map((sink) => [placeId(sink.node), sink.kind]),
  );
  writeRelation(
    folder,
    "cookieWrite",
    cookieWrites.map((write) => [write.name, placeId(write.node)]),
  );
  writeRelation(
    folder,
    "cookieRead",
    cookieReads.map((read) => [read.name, placeId(read.node)]),
  );
  writeRelation(
    folder,
    "recognizedSanitizer",
    sanitizedResults.map(({ call, kind }) => [placeId(call), kind]),
  );
}
