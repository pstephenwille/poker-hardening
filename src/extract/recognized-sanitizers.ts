import { type CallExpression, type SourceFile, SyntaxKind } from "ts-morph";
import {
  calledFunctions,
  type FunctionWithCode,
} from "./flow-between-functions.ts";
import type { SinkKind } from "./roles.ts";

export interface RecognizedSanitizer {
  sanitizer: FunctionWithCode;
  kind: SinkKind;
}

export interface SanitizedResult {
  call: CallExpression;
  kind: SinkKind;
}

/** If a call could run several functions, all of them must be approved. */
function kindsSanitizedBy(
  call: CallExpression,
  recognized: RecognizedSanitizer[],
): SinkKind[] {
  const kindsPerFunction = calledFunctions(call).map((called) =>
    recognized
      .filter(({ sanitizer }) => sanitizer === called)
      .map(({ kind }) => kind),
  );
  const [firstKinds = [], ...otherKinds] = kindsPerFunction;
  return firstKinds.filter((kind) =>
    otherKinds.every((kinds) => kinds.includes(kind)),
  );
}

export function findSanitizedResults(
  file: SourceFile,
  recognized: RecognizedSanitizer[],
): SanitizedResult[] {
  return file
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .flatMap((call) =>
      kindsSanitizedBy(call, recognized).map((kind) => ({ call, kind })),
    );
}
