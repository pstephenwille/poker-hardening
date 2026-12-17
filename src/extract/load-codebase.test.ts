import { describe, expect, test } from "vitest";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { loadCodebase } from "./load-codebase.ts";

const TSCONFIG = JSON.stringify({
  compilerOptions: { module: "NodeNext", allowImportingTsExtensions: true },
});

describe("A codebase that can be fully understood", () => {
  test("loads the files named by tsconfig.json", () => {
    const folder = temporaryFolder({
      "tsconfig.json": TSCONFIG,
      "main.ts": 'import { helper } from "./helper.ts"; helper();',
      "helper.ts": "export function helper() {}",
    });

    const names = loadCodebase(folder)
      .getSourceFiles()
      .map((file) => file.getBaseName());

    expect(names.sort()).toEqual(["helper.ts", "main.ts"]);
  });
});

describe("A codebase with gaps is refused, because scanning it could miss candidates", () => {
  test("stops when there is no tsconfig.json", () => {
    const folder = temporaryFolder({ "main.ts": "" });

    expect(() => loadCodebase(folder)).toThrow(`No tsconfig.json in ${folder}`);
  });

  test("stops when tsconfig.json matches no files", () => {
    const folder = temporaryFolder({ "tsconfig.json": TSCONFIG });

    expect(() => loadCodebase(folder)).toThrow("matches no source files");
  });

  test("stops when an import cannot be resolved, naming it and its file", () => {
    const folder = temporaryFolder({
      "tsconfig.json": TSCONFIG,
      "main.ts": 'import { Hono } from "hono"; new Hono();',
    });

    expect(() => loadCodebase(folder)).toThrow(/"hono" in main\.ts/);
  });

  test("stops when a re-export cannot be resolved", () => {
    const folder = temporaryFolder({
      "tsconfig.json": TSCONFIG,
      "main.ts": 'export { missing } from "./missing.ts";',
    });

    expect(() => loadCodebase(folder)).toThrow(/"\.\/missing\.ts" in main\.ts/);
  });
});
