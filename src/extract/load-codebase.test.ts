import { join, relative } from "node:path";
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

describe("A codebase whose tsconfig.json only references other configs, as in Vite's React template", () => {
  const viteStyleConfigs = {
    "tsconfig.json": JSON.stringify({
      files: [],
      references: [
        { path: "./tsconfig.app.json" },
        { path: "./tsconfig.node.json" },
      ],
    }),
    "tsconfig.app.json": `{
      // Vite writes comments in its configs.
      "compilerOptions": { "jsx": "react-jsx", "allowImportingTsExtensions": true, "noEmit": true },
      "include": ["src"]
    }`,
    "tsconfig.node.json": JSON.stringify({ include: ["vite.config.ts"] }),
    "src/main.tsx":
      'import { Page } from "./page.tsx"; export const app = <Page />;',
    "src/page.tsx": "export function Page() { return <p>Hello</p>; }",
    "vite.config.ts": "export default {};",
  };

  test("loads the files of every referenced config", () => {
    const folder = temporaryFolder(viteStyleConfigs);

    const names = loadCodebase(folder)
      .getSourceFiles()
      .map((file) => relative(folder, file.getFilePath()));

    expect(names.sort()).toEqual([
      "src/main.tsx",
      "src/page.tsx",
      "vite.config.ts",
    ]);
  });

  test("stops when a referenced config is missing, naming it", () => {
    const { "tsconfig.node.json": _left, ...withoutNodeConfig } =
      viteStyleConfigs;
    const folder = temporaryFolder(withoutNodeConfig);

    expect(() => loadCodebase(folder)).toThrow(
      `tsconfig.json references ${join(folder, "tsconfig.node.json")}, which doesn't exist`,
    );
  });
});
