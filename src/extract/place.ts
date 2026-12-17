import { relative, resolve } from "node:path";
import type { Node } from "ts-morph";

export interface Place {
  id: string;
  file: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

/**
 * The end is part of the name because nested expressions can start at the same
 * character: `a`, `a.b` and `a.b ?? c` all do.
 */
export function placeOf(node: Node, root: string): Place {
  const sourceFile = node.getSourceFile();
  const file = relative(resolve(root), sourceFile.getFilePath());
  const start = sourceFile.getLineAndColumnAtPos(node.getStart());
  const end = sourceFile.getLineAndColumnAtPos(node.getEnd());
  return {
    id: `${file}:${start.line}:${start.column}-${end.line}:${end.column}`,
    file,
    startLine: start.line,
    startColumn: start.column,
    endLine: end.line,
    endColumn: end.column,
  };
}
