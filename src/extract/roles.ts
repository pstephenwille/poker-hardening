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

const HTML_PROPERTIES: LibraryMember[] = ["innerHTML", "outerHTML"].map(
  (memberName) => ({ packageName: DOM, ownerName: "Element", memberName }),
);

interface HtmlMethod {
  method: LibraryMember;
  firstHtmlArgument: number;
}

const HTML_METHODS: HtmlMethod[] = [
  {
    method: {
      packageName: DOM,
      ownerName: "Element",
      memberName: "insertAdjacentHTML",
    },
    firstHtmlArgument: 1,
  },
  ...["write", "writeln"].map((memberName) => ({
    method: { packageName: DOM, ownerName: "Document", memberName },
    firstHtmlArgument: 0,
  })),
];

const RAW_HTML_ATTRIBUTE = "dangerouslySetInnerHTML";

const NAVIGATION_METHODS: LibraryMember[] = [
  { packageName: DOM, ownerName: "Location", memberName: "assign" },
  { packageName: DOM, ownerName: "Location", memberName: "replace" },
  { packageName: DOM, ownerName: "Window", memberName: "open" },
];

const NAVIGATION_PROPERTIES: LibraryMember[] = [
  { packageName: DOM, ownerName: "Location", memberName: "href" },
  { packageName: DOM, ownerName: "Window", memberName: "location" },
];

/** The global `location` is declared as a variable, not as a member of Window. */
const isGlobalLocation = (target: Node) =>
  Node.isIdentifier(target) &&
  target.getText() === "location" &&
  (target
    .getSymbol()
    ?.getDeclarations()
    .some((declaration) => isInPackage(declaration, DOM)) ??
    false);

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

function findRedirects(file: SourceFile): Sink[] {
  return file
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .filter((call) => callsMethod(call, REDIRECT))
    .flatMap((call) => call.getArguments().slice(0, 1))
    .map((destination) => ({ node: destination, kind: "open-redirect" }));
}

function assignedHtml(file: SourceFile): Node[] {
  return file
    .getDescendantsOfKind(SyntaxKind.BinaryExpression)
    .filter((assignment) => {
      const operator = assignment.getOperatorToken().getKind();
      return (
        (operator === SyntaxKind.EqualsToken ||
          operator === SyntaxKind.PlusEqualsToken) &&
        HTML_PROPERTIES.some((property) =>
          accessesMember(assignment.getLeft(), property),
        )
      );
    })
    .map((assignment) => assignment.getRight());
}

function htmlArguments(file: SourceFile): Node[] {
  return file
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .flatMap((call) =>
      HTML_METHODS.filter(({ method }) => callsMethod(call, method)).flatMap(
        ({ firstHtmlArgument }) => call.getArguments().slice(firstHtmlArgument),
      ),
    );
}

/** React passes `__html` to the browser unescaped. */
function rawHtmlInJsx(file: SourceFile): Node[] {
  return file
    .getDescendantsOfKind(SyntaxKind.JsxAttribute)
    .filter(
      (attribute) => attribute.getNameNode().getText() === RAW_HTML_ATTRIBUTE,
    )
    .flatMap((attribute) => {
      const value = attribute.getInitializer();
      const expression = Node.isJsxExpression(value)
        ? value.getExpression()
        : undefined;
      if (!Node.isObjectLiteralExpression(expression)) {
        return expression ? [expression] : [];
      }
      const html = expression.getProperty("__html");
      if (Node.isPropertyAssignment(html)) {
        return html.getInitializer() ?? [];
      }
      return Node.isShorthandPropertyAssignment(html)
        ? [html.getNameNode()]
        : [];
    });
}

function navigationAddresses(file: SourceFile): Node[] {
  const calledWith = file
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .filter((call) =>
      NAVIGATION_METHODS.some((method) => callsMethod(call, method)),
    )
    .flatMap((call) => call.getArguments().slice(0, 1));
  const assigned = file
    .getDescendantsOfKind(SyntaxKind.BinaryExpression)
    .filter((assignment) => {
      const target = assignment.getLeft();
      return (
        assignment.getOperatorToken().getKind() === SyntaxKind.EqualsToken &&
        (isGlobalLocation(target) ||
          NAVIGATION_PROPERTIES.some((property) =>
            accessesMember(target, property),
          ))
      );
    })
    .map((assignment) => assignment.getRight());
  return [...calledWith, ...assigned];
}

/** The address can be another site, an open redirect, or a javascript: URL, which runs a script. */
function findNavigationSinks(file: SourceFile): Sink[] {
  return navigationAddresses(file).flatMap((address): Sink[] => [
    { node: address, kind: "open-redirect" },
    { node: address, kind: "xss" },
  ]);
}

function findHtmlSinks(file: SourceFile): Sink[] {
  return [
    ...assignedHtml(file),
    ...htmlArguments(file),
    ...rawHtmlInJsx(file),
  ].map((html) => ({ node: html, kind: "xss" }));
}

export function findSinks(file: SourceFile): Sink[] {
  return [
    ...findRedirects(file),
    ...findNavigationSinks(file),
    ...findHtmlSinks(file),
  ].sort((left, right) => left.node.getStart() - right.node.getStart());
}
