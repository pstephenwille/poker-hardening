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

type FunctionWithCode =
  ArrowFunction | FunctionDeclaration | FunctionExpression | MethodDeclaration;

function isFunctionWithCode(node: Node | undefined): node is FunctionWithCode {
  return (
    (Node.isArrowFunction(node) ||
      Node.isFunctionDeclaration(node) ||
      Node.isFunctionExpression(node) ||
      Node.isMethodDeclaration(node)) &&
    node.getBody() !== undefined
  );
}

function calledFunctions(call: CallExpression): FunctionWithCode[] {
  const callee = call.getExpression();
  const name = Node.isPropertyAccessExpression(callee)
    ? callee.getNameNode()
    : callee;
  const symbol = name.getSymbol();
  const declarations =
    (symbol?.getAliasedSymbol() ?? symbol)?.getDeclarations() ?? [];
  return declarations
    .map((declaration) =>
      Node.isVariableDeclaration(declaration)
        ? declaration.getInitializer()
        : declaration,
    )
    .filter(isFunctionWithCode)
    .filter((declaration) => !declaration.getSourceFile().isInNodeModules());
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
      declaredNames(parameter.getNameNode()).map((name) => ({
        from: value,
        to: name,
      })),
    );
  });
  const intoResult = returnedExpressions(called).map((expression) => ({
    from: expression,
    to: call,
  }));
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
