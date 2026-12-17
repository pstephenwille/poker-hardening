import {
  type BinaryExpression,
  type Identifier,
  Node,
  type SourceFile,
  SyntaxKind,
  type Symbol as TypeScriptSymbol,
} from "ts-morph";
import type { Flow } from "./flow.ts";

const VALUE_OPERATORS = new Set([
  SyntaxKind.QuestionQuestionToken,
  SyntaxKind.BarBarToken,
  SyntaxKind.AmpersandAmpersandToken,
  SyntaxKind.PlusToken,
]);

const ASSIGNMENT_OPERATORS = new Set([
  SyntaxKind.EqualsToken,
  SyntaxKind.PlusEqualsToken,
  SyntaxKind.QuestionQuestionEqualsToken,
  SyntaxKind.BarBarEqualsToken,
  SyntaxKind.AmpersandAmpersandEqualsToken,
]);

/** A destructuring pattern declares several names, so one value can flow to many. */
export function declaredNames(nameNode: Node): Node[] {
  if (
    !Node.isObjectBindingPattern(nameNode) &&
    !Node.isArrayBindingPattern(nameNode)
  ) {
    return [nameNode];
  }
  return nameNode
    .getElements()
    .filter(Node.isBindingElement)
    .flatMap((element) => declaredNames(element.getNameNode()));
}

function declaredVariable(symbol: TypeScriptSymbol | undefined): Node[] {
  const declarations =
    (symbol?.getAliasedSymbol() ?? symbol)?.getDeclarations() ?? [];
  return declarations
    .filter(
      (declaration) =>
        Node.isVariableDeclaration(declaration) ||
        Node.isParameterDeclaration(declaration) ||
        Node.isBindingElement(declaration),
    )
    .map((declaration) => declaration.getNameNode());
}

function identifierSymbol(identifier: Identifier) {
  const parent = identifier.getParent();
  return Node.isShorthandPropertyAssignment(parent)
    ? parent.getValueSymbol()
    : identifier.getSymbol();
}

function sourcesOfBinary(expression: BinaryExpression): Node[] {
  const operator = expression.getOperatorToken().getKind();
  if (VALUE_OPERATORS.has(operator)) {
    return [expression.getLeft(), expression.getRight()];
  }
  return ASSIGNMENT_OPERATORS.has(operator) ? [expression.getRight()] : [];
}

/** The parts of an expression whose value can become the expression's own value. */
function valueSources(node: Node): Node[] {
  if (Node.isIdentifier(node)) {
    return declaredVariable(identifierSymbol(node)).filter(
      (name) => name !== node,
    );
  }
  if (Node.isBinaryExpression(node)) {
    return sourcesOfBinary(node);
  }
  if (Node.isConditionalExpression(node)) {
    return [node.getWhenTrue(), node.getWhenFalse()];
  }
  if (Node.isTemplateExpression(node)) {
    return node.getTemplateSpans().map((span) => span.getExpression());
  }
  if (Node.isObjectLiteralExpression(node)) {
    return node.getProperties().flatMap((property) => {
      if (Node.isPropertyAssignment(property)) {
        return property.getInitializer() ?? [];
      }
      if (Node.isShorthandPropertyAssignment(property)) {
        return property.getNameNode();
      }
      return Node.isSpreadAssignment(property) ? property.getExpression() : [];
    });
  }
  if (Node.isArrayLiteralExpression(node)) {
    return node.getElements();
  }
  if (
    Node.isAwaitExpression(node) ||
    Node.isParenthesizedExpression(node) ||
    Node.isAsExpression(node) ||
    Node.isSatisfiesExpression(node) ||
    Node.isNonNullExpression(node) ||
    Node.isSpreadElement(node) ||
    Node.isPropertyAccessExpression(node) ||
    Node.isElementAccessExpression(node)
  ) {
    return [node.getExpression()];
  }
  return [];
}

function flowsIntoNames(value: Node | undefined, nameNode: Node): Flow[] {
  return value
    ? declaredNames(nameNode).map((name) => ({ from: value, to: name }))
    : [];
}

function flowsIntoVariables(node: Node): Flow[] {
  if (
    Node.isVariableDeclaration(node) ||
    Node.isParameterDeclaration(node) ||
    Node.isBindingElement(node)
  ) {
    return flowsIntoNames(node.getInitializer(), node.getNameNode());
  }
  if (Node.isForOfStatement(node)) {
    const loopVariable = node.getInitializer();
    return Node.isVariableDeclarationList(loopVariable)
      ? loopVariable
          .getDeclarations()
          .flatMap((declaration) =>
            flowsIntoNames(node.getExpression(), declaration.getNameNode()),
          )
      : [];
  }
  if (
    Node.isBinaryExpression(node) &&
    ASSIGNMENT_OPERATORS.has(node.getOperatorToken().getKind())
  ) {
    const target = node.getLeft();
    return Node.isIdentifier(target)
      ? declaredVariable(target.getSymbol()).map((name) => ({
          from: node.getRight(),
          to: name,
        }))
      : [];
  }
  return [];
}

/**
 * Conditions are ignored on purpose: a checked value still flows, so the check stays on
 * the path for the judge to assess.
 */
export function findFlowsWithinFunctions(file: SourceFile): Flow[] {
  return file
    .getDescendants()
    .flatMap((node) => [
      ...valueSources(node).map((source) => ({ from: source, to: node })),
      ...flowsIntoVariables(node),
    ]);
}
