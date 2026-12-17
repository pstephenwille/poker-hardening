import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { Node, type Project, SyntaxKind } from "ts-morph";
import { excerptsOf } from "../extract/excerpts.ts";
import {
  type FunctionWithCode,
  isFunctionWithCode,
} from "../extract/flow-between-functions.ts";

export function nameOf(candidate: FunctionWithCode): string | undefined {
  const variable = candidate.getParentIfKind(SyntaxKind.VariableDeclaration);
  const ownName = Node.isArrowFunction(candidate)
    ? undefined
    : candidate.getName();
  return ownName ?? variable?.getName();
}

export function findFunctionNamed(
  name: string,
  file: string,
  codebase: Project,
  root: string,
): FunctionWithCode | undefined {
  const matches = (
    codebase.getSourceFile(join(resolve(root), file))?.getDescendants() ?? []
  )
    .filter(isFunctionWithCode)
    .filter((candidate) => nameOf(candidate) === name);
  if (matches.length > 1) {
    throw new Error(`${file} has several functions named ${name}`);
  }
  return matches[0];
}

/** Covers everything the function uses, because editing a helper can undo a check. */
export function codeFingerprintOf(code: Node, root: string): string {
  const codeWithoutLineNumbers = excerptsOf([code], root).map((excerpt) => [
    excerpt.file,
    excerpt.code,
  ]);
  return createHash("sha256")
    .update(JSON.stringify(codeWithoutLineNumbers))
    .digest("hex");
}
