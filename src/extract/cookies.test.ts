import { describe, expect, test } from "vitest";
import {
  type CookieUse,
  findCookieReads,
  findCookieWrites,
} from "./cookies.ts";
import { loadCodebase } from "./load-codebase.ts";

function honoFile(code: string) {
  return loadCodebase("practice-app").createSourceFile(
    "practice-app/src/extra.ts",
    `import type { Context } from "hono";
     import { getCookie, getSignedCookie, setCookie, setSignedCookie } from "hono/cookie";
     declare const c: Context;
     ${code}`,
  );
}

const described = (uses: CookieUse[]) =>
  uses.map(({ name, node }) => `${name}: ${node.getText()}`);

const writesIn = (code: string) => described(findCookieWrites(honoFile(code)));
const readsIn = (code: string) => described(findCookieReads(honoFile(code)));

describe("Writing a cookie records its name and the value written", () => {
  test.each([
    ["a name in quotes", 'setCookie(c, "theme", "dark");'],
    [
      "a name in a constant",
      'const THEME = "theme"; setCookie(c, THEME, "dark");',
    ],
    ["a signed cookie", 'setSignedCookie(c, "theme", "dark", "secret");'],
  ])("with %s", (_label, code) => {
    expect(writesIn(code)).toEqual(['theme: "dark"']);
  });
});

describe("Reading a cookie records its name and the value read", () => {
  test("with getCookie", () => {
    expect(readsIn('getCookie(c, "theme");')).toEqual([
      'theme: getCookie(c, "theme")',
    ]);
  });

  test("with a signed cookie, whose name comes after the secret", () => {
    expect(readsIn('getSignedCookie(c, "secret", "theme");')).toEqual([
      'theme: getSignedCookie(c, "secret", "theme")',
    ]);
  });
});

describe("A cookie that could have any name is recorded as *", () => {
  test("when the name is only known when the app runs", () => {
    expect(
      writesIn('function save(name: string) { setCookie(c, name, "dark"); }'),
    ).toEqual(['*: "dark"']);
  });

  test("when every cookie is read at once", () => {
    expect(readsIn("getCookie(c);")).toEqual(["*: getCookie(c)"]);
  });
});

describe("Code that has nothing to do with Hono's cookies", () => {
  test("is ignored, even if a function has the same name", () => {
    const file = loadCodebase("practice-app").createSourceFile(
      "practice-app/src/extra.ts",
      'function setCookie(...values: string[]) {} setCookie("c", "theme", "dark");',
    );

    expect(findCookieWrites(file)).toEqual([]);
  });
});
