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

/** A method or property of a class or interface that a package declares. */
interface LibraryMember {
  packageName: string;
  ownerName: string;
  memberName: string;
}

interface LibraryFunction {
  packageName: string;
  functionName: string;
}

/** The DOM's types are declared in TypeScript's own lib.dom.d.ts. */
const DOM = "typescript";

const SOURCE_METHODS: LibraryMember[] = [
  { packageName: "hono", ownerName: "HonoRequest", memberName: "query" },
  { packageName: "hono", ownerName: "HonoRequest", memberName: "queries" },
  { packageName: DOM, ownerName: "URLSearchParams", memberName: "get" },
  { packageName: DOM, ownerName: "URLSearchParams", memberName: "getAll" },
];

const SOURCE_PROPERTIES: LibraryMember[] = ["search", "hash", "href"].map(
  (memberName) => ({ packageName: DOM, ownerName: "Location", memberName }),
);

const SOURCE_FUNCTIONS: LibraryFunction[] = [
  { packageName: "react-router", functionName: "useParams" },
];

const REDIRECT: LibraryMember = {
  packageName: "hono",
  ownerName: "Context",
  memberName: "redirect",
};

const isInPackage = (declaration: Node, packageName: string) =>
  declaration
    .getSourceFile()
    .getFilePath()
    .includes(`/node_modules/${packageName}/`);

function isMemberDeclaration(declaration: Node, member: LibraryMember) {
  const owner = declaration.getFirstAncestor(
    (ancestor) =>
      Node.isClassDeclaration(ancestor) ||
      Node.isInterfaceDeclaration(ancestor),
  );
  return (
    (Node.isClassDeclaration(owner) || Node.isInterfaceDeclaration(owner)) &&
    owner.getName() === member.ownerName &&
    isInPackage(declaration, member.packageName)
  );
}

function accessesMember(access: Node, member: LibraryMember): boolean {
  if (
    !Node.isPropertyAccessExpression(access) ||
    access.getName() !== member.memberName
  ) {
    return false;
  }
  const declarations = access.getNameNode().getSymbol()?.getDeclarations();
  return (
    declarations?.some((declaration) =>
      isMemberDeclaration(declaration, member),
    ) ?? false
  );
}

const callsMethod = (call: CallExpression, method: LibraryMember) =>
  accessesMember(call.getExpression(), method);

function callsFunction(call: CallExpression, library: LibraryFunction) {
  const callee = call.getExpression();
  if (!Node.isIdentifier(callee)) {
    return false;
  }
  const symbol = callee.getSymbol();
  const declarations =
    (symbol?.getAliasedSymbol() ?? symbol)?.getDeclarations() ?? [];
  return declarations.some(
    (declaration) =>
      Node.isFunctionDeclaration(declaration) &&
      declaration.getName() === library.functionName &&
      isInPackage(declaration, library.packageName),
  );
}

function isAssignedTo(access: Node): boolean {
  const parent = access.getParent();
  return (
    Node.isBinaryExpression(parent) &&
    parent.getOperatorToken().getKind() === SyntaxKind.EqualsToken &&
    parent.getLeft() === access
  );
}

const isSourceCall = (call: CallExpression) =>
  SOURCE_METHODS.some((method) => callsMethod(call, method)) ||
  SOURCE_FUNCTIONS.some((library) => callsFunction(call, library));

const isSourceRead = (access: Node) =>
  !isAssignedTo(access) &&
  SOURCE_PROPERTIES.some((property) => accessesMember(access, property));

export function findSources(file: SourceFile): Node[] {
  const calls = file
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .filter(isSourceCall);
  const reads = file
    .getDescendantsOfKind(SyntaxKind.PropertyAccessExpression)
    .filter(isSourceRead);
  return [...calls, ...reads].sort(
    (left, right) => left.getStart() - right.getStart(),
  );
}

export function findSinks(file: SourceFile): Sink[] {
  return file
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .filter((call) => callsMethod(call, REDIRECT))
    .flatMap((call) => call.getArguments().slice(0, 1))
    .map((destination) => ({ node: destination, kind: "open-redirect" }));
}
