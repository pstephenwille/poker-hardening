import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import planted from "../planted.json" with { type: "json" };
import { app } from "./app.ts";

const SOURCE_FOLDER = new URL("./", import.meta.url);
const HINT = /vulnerab|safe|attack|exploit|sanitiz|evil/i;

const sourceFiles = readdirSync(SOURCE_FOLDER).filter(
  (name) => !name.endsWith(".test.ts"),
);

describe("The practice app can be used to check the scanner", () => {
  test("every route has a right answer", () => {
    const routes = app.routes.map((route) => route.path);
    expect(planted.map((answer) => answer.route).sort()).toEqual(routes.sort());
  });

  test.each(sourceFiles)("%s does not hint at the answer", (name) => {
    const code = readFileSync(new URL(name, SOURCE_FOLDER), "utf8");
    expect(code).not.toMatch(HINT);
  });
});
