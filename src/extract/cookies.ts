import {
  type CallExpression,
  type Node,
  type SourceFile,
  SyntaxKind,
} from "ts-morph";

/** Matches every cookie, so that a name the code doesn't reveal can't hide a path. */
const ANY_COOKIE = "*";

export interface CookieUse {
  name: string;
  node: Node;
}

interface ArgumentPositions {
  name: number;
  value: number;
}

const WRITERS = new Map<string, ArgumentPositions>([
  ["setCookie", { name: 1, value: 2 }],
  ["setSignedCookie", { name: 1, value: 2 }],
]);

const NAME_POSITION_IN_READERS = new Map([
  ["getCookie", 1],
  ["getSignedCookie", 2],
]);

function honoFunctionName(call: CallExpression): string | undefined {
  const symbol = call.getExpression().getSymbol();
  const original = symbol?.getAliasedSymbol() ?? symbol;
  const isFromHono = original
    ?.getDeclarations()
    .some((declaration) =>
      declaration.getSourceFile().getFilePath().includes("/node_modules/hono/"),
    );
  return isFromHono ? original?.getName() : undefined;
}

function cookieName(argument: Node | undefined): string {
  const name = argument?.getType().getLiteralValue();
  return typeof name === "string" ? name : ANY_COOKIE;
}

function callsIn(file: SourceFile): CallExpression[] {
  return file.getDescendantsOfKind(SyntaxKind.CallExpression);
}

export function findCookieWrites(file: SourceFile): CookieUse[] {
  return callsIn(file).flatMap((call) => {
    const positions = WRITERS.get(honoFunctionName(call) ?? "");
    const value = positions && call.getArguments()[positions.value];
    return value
      ? [{ name: cookieName(call.getArguments()[positions.name]), node: value }]
      : [];
  });
}

export function findCookieReads(file: SourceFile): CookieUse[] {
  return callsIn(file).flatMap((call) => {
    const position = NAME_POSITION_IN_READERS.get(honoFunctionName(call) ?? "");
    return position === undefined
      ? []
      : [{ name: cookieName(call.getArguments()[position]), node: call }];
  });
}
