import { type JsxAttribute, Node, type SourceFile, SyntaxKind } from "ts-morph";
import type { Flow } from "./flow.ts";
import {
  type FunctionWithCode,
  functionsNamed,
} from "./flow-between-functions.ts";
import { declaredNames } from "./flow-within-functions.ts";

function attributeValue(attribute: JsxAttribute): Node | undefined {
  const initializer = attribute.getInitializer();
  return Node.isJsxExpression(initializer)
    ? initializer.getExpression()
    : undefined;
}

function componentsRenderedBy(attribute: JsxAttribute): FunctionWithCode[] {
  const element = attribute.getFirstAncestor(
    (ancestor) =>
      Node.isJsxOpeningElement(ancestor) ||
      Node.isJsxSelfClosingElement(ancestor),
  );
  if (
    !Node.isJsxOpeningElement(element) &&
    !Node.isJsxSelfClosingElement(element)
  ) {
    return [];
  }
  return functionsNamed(element.getTagNameNode());
}

/** A destructured component receives only the prop of the same name. A props object receives them all. */
function propsReceiving(component: FunctionWithCode, propName: string): Node[] {
  const [props] = component.getParameters();
  if (!props) {
    return [];
  }
  const pattern = props.getNameNode();
  if (!Node.isObjectBindingPattern(pattern)) {
    return [pattern];
  }
  return pattern
    .getElements()
    .filter(
      (element) =>
        (element.getPropertyNameNode()?.getText() ?? element.getName()) ===
        propName,
    )
    .flatMap((element) => declaredNames(element.getNameNode()));
}

/** `<Banner html={value} />` calls `Banner` with `{ html: value }`, in all but syntax. */
export function findFlowsIntoComponents(file: SourceFile): Flow[] {
  return file
    .getDescendantsOfKind(SyntaxKind.JsxAttribute)
    .flatMap((attribute) => {
      const value = attributeValue(attribute);
      if (!value) {
        return [];
      }
      const propName = attribute.getNameNode().getText();
      const element = attribute.getParentOrThrow().getParentOrThrow();
      return componentsRenderedBy(attribute)
        .flatMap((component) => propsReceiving(component, propName))
        .map(
          (prop): Flow => ({
            from: value,
            to: prop,
            call: { site: element, direction: "into" },
          }),
        );
    });
}
