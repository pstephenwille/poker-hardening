import {
  type ArrowFunction,
  type CallExpression,
  type FunctionDeclaration,
  type FunctionExpression,
  type MethodDeclaration,
  type NewExpression,
  Node,
  type SourceFile,
  SyntaxKind,
} from "ts-morph";
import type { Flow } from "./flow.ts";
import { declaredNames } from "./flow-within-functions.ts";

export type FunctionWithCode =
  ArrowFunction | FunctionDeclaration | FunctionExpression | MethodDeclaration;

export function isFunctionWithCode(
  node: Node | undefined,
): node is FunctionWithCode {
  return (
    (Node.isArrowFunction(node) ||
      Node.isFunctionDeclaration(node) ||
      Node.isFunctionExpression(node) ||
      Node.isMethodDeclaration(node)) &&
    node.getBody() !== undefined
  );
}

function declarationsOf(name: Node): Node[] {
  const symbol = name.getSymbol();
  return (symbol?.getAliasedSymbol() ?? symbol)?.getDeclarations() ?? [];
}

/** A function can reach its caller through variables and object properties. */
function functionsBehind(declaration: Node): FunctionWithCode[] {
  if (isFunctionWithCode(declaration)) {
    return [declaration];
  }
  if (Node.isShorthandPropertyAssignment(declaration)) {
    return (
      declaration
        .getValueSymbol()
        ?.getDeclarations()
        .flatMap(functionsBehind) ?? []
    );
  }
  if (
    Node.isVariableDeclaration(declaration) ||
    Node.isPropertyAssignment(declaration)
  ) {
    const value = declaration.getInitializer();
    if (Node.isIdentifier(value)) {
      return declarationsOf(value).flatMap(functionsBehind);
    }
    return isFunctionWithCode(value) ? [value] : [];
  }
  return [];
}

/** Only functions in the codebase, because outside code isn't analyzed. */
export function functionsNamed(name: Node): FunctionWithCode[] {
  return declarationsOf(name)
    .flatMap(functionsBehind)
    .filter((declaration) => !declaration.getSourceFile().isInNodeModules());
}

export function calledFunctions(call: CallExpression): FunctionWithCode[] {
  const callee = call.getExpression();
  return functionsNamed(
    Node.isPropertyAccessExpression(callee) ? callee.getNameNode() : callee,
  );
}

function returnedExpressions(called: FunctionWithCode): Node[] {
  const body = called.getBody();
  if (body && !Node.isBlock(body)) {
    return [body];
  }
  return called
    .getDescendantsOfKind(SyntaxKind.ReturnStatement)
    .filter(
      (statement) =>
        statement.getFirstAncestor(
          (ancestor) =>
            Node.isFunctionLikeDeclaration(ancestor) ||
            Node.isFunctionExpression(ancestor),
        ) === called,
    )
    .flatMap((statement) => statement.getExpression() ?? []);
}

function flowsThroughFunction(
  call: CallExpression,
  called: FunctionWithCode,
): Flow[] {
  const callArguments = call.getArguments();
  const intoParameters = called.getParameters().flatMap((parameter, index) => {
    const values = parameter.isRestParameter()
      ? callArguments.slice(index)
      : callArguments.slice(index, index + 1);
    return values.flatMap((value) =>
      declaredNames(parameter.getNameNode()).map(
        (name): Flow => ({
          from: value,
          to: name,
          call: { site: call, direction: "into" },
        }),
      ),
    );
  });
  const intoResult = returnedExpressions(called).map(
    (expression): Flow => ({
      from: expression,
      to: call,
      call: { site: call, direction: "out of" },
    }),
  );
  return [...intoParameters, ...intoResult];
}

/**
 * Outside code isn't analyzed, so its result is assumed to depend on everything it was
 * given. That can create extra candidates, but it never hides one.
 */
function flowsThroughOutsideCode(call: CallExpression | NewExpression): Flow[] {
  return [call.getExpression(), ...call.getArguments()].map((value) => ({
    from: value,
    to: call,
  }));
}

export function findFlowsBetweenFunctions(file: SourceFile): Flow[] {
  const fromCalls = file
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .flatMap((call) => {
      const called = calledFunctions(call);
      return called.length > 0
        ? called.flatMap((target) => flowsThroughFunction(call, target))
        : flowsThroughOutsideCode(call);
    });
  const fromConstructors = file
    .getDescendantsOfKind(SyntaxKind.NewExpression)
    .flatMap(flowsThroughOutsideCode);
  return [...fromCalls, ...fromConstructors];
}
