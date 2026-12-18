import {
  type CallExpression,
  Node,
  type SourceFile,
  SyntaxKind,
} from "ts-morph";

export const SINK_KINDS = ["open-redirect", "xss"] as const;

export type SinkKind = (typeof SINK_KINDS)[number];

export interface Sink {
  node: Node;
  kind: SinkKind;
}

interface LibraryMethod {
  packageName: string;
  className: string;
  methodName: string;
}

const SOURCE_METHODS: LibraryMethod[] = [
  { packageName: "hono", className: "HonoRequest", methodName: "query" },
  { packageName: "hono", className: "HonoRequest", methodName: "queries" },
];

const REDIRECT: LibraryMethod = {
  packageName: "hono",
  className: "Context",
  methodName: "redirect",
};

function isMethodDeclaration(declaration: Node, method: LibraryMethod) {
  const owner = declaration.getFirstAncestorByKind(SyntaxKind.ClassDeclaration);
  return (
    owner?.getName() === method.className &&
    declaration
      .getSourceFile()
      .getFilePath()
      .includes(`/node_modules/${method.packageName}/`)
  );
}

function callsMethod(call: CallExpression, method: LibraryMethod): boolean {
  const callee = call.getExpression();
  if (
    !Node.isPropertyAccessExpression(callee) ||
    callee.getName() !== method.methodName
  ) {
    return false;
  }
  const declarations = callee.getNameNode().getSymbol()?.getDeclarations();
  return (
    declarations?.some((declaration) =>
      isMethodDeclaration(declaration, method),
    ) ?? false
  );
}

export function findSources(file: SourceFile): CallExpression[] {
  return file
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .filter((call) =>
      SOURCE_METHODS.some((method) => callsMethod(call, method)),
    );
}

export function findSinks(file: SourceFile): Sink[] {
  return file
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .filter((call) => callsMethod(call, REDIRECT))
    .flatMap((call) => call.getArguments().slice(0, 1))
    .map((destination) => ({ node: destination, kind: "open-redirect" }));
}
