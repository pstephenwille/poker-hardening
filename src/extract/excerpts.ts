import { join, relative, resolve } from "node:path";
import { Node, type Project, type SourceFile, SyntaxKind } from "ts-morph";
import type { Place } from "./place.ts";

/** A piece of the codebase, in whole lines. */
export interface Excerpt {
  file: string;
  startLine: number;
  code: string;
}

function isFunction(node: Node): boolean {
  return (
    Node.isFunctionLikeDeclaration(node) || Node.isFunctionExpression(node)
  );
}

function isTopLevel(statement: Node): boolean {
  return Node.isSourceFile(statement.getParent());
}

function fileOf(place: Place, codebase: Project, root: string): SourceFile {
  return codebase.getSourceFileOrThrow(join(resolve(root), place.file));
}

function positionIn(file: SourceFile, line: number, column: number): number {
  return file.compilerNode.getPositionOfLineAndCharacter(line - 1, column - 1);
}

export function textAt(place: Place, codebase: Project, root: string): string {
  const file = fileOf(place, codebase, root);
  return file
    .getFullText()
    .slice(
      positionIn(file, place.startLine, place.startColumn),
      positionIn(file, place.endLine, place.endColumn),
    );
}

function nodeAt(place: Place, codebase: Project, root: string): Node {
  const file = fileOf(place, codebase, root);
  const node = file.getDescendantAtPos(
    positionIn(file, place.startLine, place.startColumn),
  );
  if (!node) {
    throw new Error(`There is no code at ${place.id}`);
  }
  return node;
}

function enclosingCode(node: Node): Node {
  return (
    node.getFirstAncestor(isFunction) ??
    node.getFirstAncestor(isTopLevel) ??
    node
  );
}

function topLevelDeclarationsUsedBy(code: Node): Node[] {
  return code
    .getDescendantsOfKind(SyntaxKind.Identifier)
    .flatMap((identifier) => {
      const symbol = identifier.getSymbol();
      return (symbol?.getAliasedSymbol() ?? symbol)?.getDeclarations() ?? [];
    })
    .filter((declaration) => {
      const file = declaration.getSourceFile();
      return !file.isDeclarationFile() && !file.isInNodeModules();
    })
    .flatMap((declaration) => {
      if (
        Node.isFunctionDeclaration(declaration) ||
        Node.isClassDeclaration(declaration)
      ) {
        return isTopLevel(declaration) ? declaration : [];
      }
      const statement = Node.isVariableDeclaration(declaration)
        ? declaration.getVariableStatement()
        : undefined;
      return statement && isTopLevel(statement) ? statement : [];
    });
}

function toExcerpt(code: Node, root: string): Excerpt {
  const sourceFile = code.getSourceFile();
  const startLine = code.getStartLineNumber();
  return {
    file: relative(resolve(root), sourceFile.getFilePath()),
    startLine,
    code: sourceFile
      .getFullText()
      .split("\n")
      .slice(startLine - 1, code.getEndLineNumber())
      .join("\n"),
  };
}

/**
 * A check can decide what happens to a value without the value passing through it, as in
 * `isAllowed(path) ? path : "/"`. The functions, classes and constants that the code uses
 * are therefore included too, and whatever those use in turn.
 */
export function excerptsOf(code: Node[], root: string): Excerpt[] {
  const pieces = new Set(code);
  for (const piece of pieces) {
    for (const used of topLevelDeclarationsUsedBy(piece)) {
      pieces.add(used);
    }
  }
  return [...pieces].map((piece) => toExcerpt(piece, root));
}

export function excerptsAlong(
  path: Place[],
  codebase: Project,
  root: string,
): Excerpt[] {
  return excerptsOf(
    path.map((place) => enclosingCode(nodeAt(place, codebase, root))),
    root,
  );
}
