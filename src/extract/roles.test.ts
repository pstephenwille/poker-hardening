import type { Node } from "ts-morph";
import { describe, expect, test } from "vitest";
import { loadCodebase } from "./load-codebase.ts";
import { findSinks, findSources } from "./roles.ts";

function honoFile(code: string) {
  return loadCodebase("practice-app").createSourceFile(
    "practice-app/src/extra.ts",
    `import { Hono, type Context } from "hono";\n${code}`,
  );
}

const texts = (nodes: Node[]) => nodes.map((node) => node.getText());

describe("Sources are where a visitor's input enters", () => {
  test("a query string value is a source", () => {
    const file = honoFile(
      'new Hono().get("/", (c) => c.text(c.req.query("next") ?? ""));',
    );

    expect(texts(findSources(file))).toEqual(['c.req.query("next")']);
  });

  test("repeated query string values are a source", () => {
    const file = honoFile(
      'new Hono().get("/", (c) => c.json(c.req.queries("tag") ?? []));',
    );

    expect(texts(findSources(file))).toEqual(['c.req.queries("tag")']);
  });

  test("a path parameter is not a source", () => {
    const file = honoFile(
      'new Hono().get("/:id", (c) => c.text(c.req.param("id")));',
    );

    expect(findSources(file)).toEqual([]);
  });
});

describe("Sinks are where a redirect gets its destination", () => {
  test("the destination of a Hono redirect is a sink", () => {
    const file = honoFile(
      "export const leave = (context: Context, url: string) => context.redirect(url, 303);",
    );

    expect(findSinks(file)).toMatchObject([{ kind: "open-redirect" }]);
    expect(texts(findSinks(file).map((sink) => sink.node))).toEqual(["url"]);
  });

  test("a redirect method that is not Hono's is not a sink", () => {
    const mailboxRoute =
      loadCodebase("practice-app").getSourceFileOrThrow("app.ts");

    const sinks = texts(findSinks(mailboxRoute).map((sink) => sink.node));

    expect(sinks).toContain("next");
    expect(sinks).not.toContain('c.req.query("to") ?? ""');
  });
});
