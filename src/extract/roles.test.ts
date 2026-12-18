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

function browserFile(code: string) {
  return loadCodebase("practice-frontend").createSourceFile(
    "practice-frontend/src/extra.tsx",
    `import { useParams, useSearchParams } from "react-router";\n${code}`,
  );
}

describe("Sources in the browser are values read from the page's URL", () => {
  test("a query string value read with URLSearchParams is a source", () => {
    const file = browserFile(
      'export const note = () => new URLSearchParams(location.search).get("note");',
    );

    expect(texts(findSources(file))).toContain(
      'new URLSearchParams(location.search).get("note")',
    );
  });

  test("so are repeated values, and values from React Router's search params", () => {
    const file = browserFile(`export function Tags() {
  const [searchParams] = useSearchParams();
  return searchParams.getAll("tag");
}`);

    expect(texts(findSources(file))).toEqual(['searchParams.getAll("tag")']);
  });

  test.each(["search", "hash", "href"])(
    "reading location.%s is a source",
    (part) => {
      const file = browserFile(`export const part = () => location.${part};`);

      expect(texts(findSources(file))).toEqual([`location.${part}`]);
    },
  );

  test("setting location.href is not a source", () => {
    const file = browserFile(
      'export const leave = () => { location.href = "/"; };',
    );

    expect(findSources(file)).toEqual([]);
  });

  test("React Router's path parameters are a source", () => {
    const file = browserFile(`export function Destination() {
  const { destination } = useParams();
  return destination;
}`);

    expect(texts(findSources(file))).toEqual(["useParams()"]);
  });

  test("a get method on another kind of object is not a source", () => {
    const file = browserFile(
      'export const label = () => new Map([["dark", "Dark"]]).get("dark");',
    );

    expect(findSources(file)).toEqual([]);
  });
});

const xssSinkTexts = (file: ReturnType<typeof browserFile>) =>
  findSinks(file)
    .filter((sink) => sink.kind === "xss")
    .map((sink) => sink.node.getText());

describe("HTML sinks are where the browser parses a value as HTML, and are of kind xss", () => {
  test("the __html of dangerouslySetInnerHTML is a sink", () => {
    const file = browserFile(
      "export const Bio = ({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />;",
    );

    expect(xssSinkTexts(file)).toEqual(["html"]);
  });

  test.each(["innerHTML", "outerHTML"])(
    "the value assigned to an element's %s is a sink",
    (property) => {
      const file = browserFile(
        `export const show = (element: Element, html: string) => { element.${property} = html; };`,
      );

      expect(xssSinkTexts(file)).toEqual(["html"]);
    },
  );

  test("the HTML given to insertAdjacentHTML is a sink, and its position isn't", () => {
    const file = browserFile(
      'export const add = (element: Element, html: string) => element.insertAdjacentHTML("beforeend", html);',
    );

    expect(xssSinkTexts(file)).toEqual(["html"]);
  });

  test.each(["write", "writeln"])(
    "what document.%s writes is a sink",
    (method) => {
      const file = browserFile(
        `export const print = (html: string) => document.${method}(html);`,
      );

      expect(xssSinkTexts(file)).toEqual(["html"]);
    },
  );

  test("reading innerHTML is not a sink", () => {
    const file = browserFile(
      "export const read = (element: Element) => element.innerHTML;",
    );

    expect(findSinks(file)).toEqual([]);
  });

  test("text rendered as a JSX child is not a sink", () => {
    const file = browserFile(
      "export const Greeting = ({ name }: { name: string }) => <p>Hello, {name}</p>;",
    );

    expect(findSinks(file)).toEqual([]);
  });
});

const sinkKindsAt = (file: ReturnType<typeof browserFile>) =>
  findSinks(file).map((sink) => `${sink.node.getText()} ${sink.kind}`);

describe("Browser navigation is a sink of both kinds, because the address can be another site or a javascript: URL", () => {
  test.each(["assign", "replace"])(
    "the address given to location.%s is a sink",
    (method) => {
      const file = browserFile(
        `export const leave = (next: string) => window.location.${method}(next);`,
      );

      expect(sinkKindsAt(file)).toEqual(["next open-redirect", "next xss"]);
    },
  );

  test("the address assigned to location.href is a sink", () => {
    const file = browserFile(
      "export const leave = (next: string) => { location.href = next; };",
    );

    expect(sinkKindsAt(file)).toEqual(["next open-redirect", "next xss"]);
  });

  test("the address assigned to window.location is a sink", () => {
    const file = browserFile(
      "export const leave = (next: string) => { window.location = next; };",
    );

    expect(sinkKindsAt(file)).toEqual(["next open-redirect", "next xss"]);
  });

  test("the address given to window.open is a sink, and the window's name isn't", () => {
    const file = browserFile(
      'export const help = (page: string) => window.open(page, "help");',
    );

    expect(sinkKindsAt(file)).toEqual(["page open-redirect", "page xss"]);
  });

  test("a link's href is not a sink, because React 19 blocks javascript: addresses and a link needs a click", () => {
    const file = browserFile(
      "export const Visit = ({ site }: { site: string }) => <a href={site}>Visit</a>;",
    );

    expect(findSinks(file)).toEqual([]);
  });
});
