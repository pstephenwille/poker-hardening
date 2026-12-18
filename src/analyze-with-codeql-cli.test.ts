import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";

describe("The analyze-with-codeql command", () => {
  test("explains how to use it when no folder is given", () => {
    const { status, stderr } = spawnSync(
      "node",
      ["src/analyze-with-codeql-cli.ts", "practice-app"],
      { encoding: "utf8" },
    );

    expect(stderr).toBe(
      "Usage: pnpm analyze-with-codeql <directory> <folder>\n",
    );
    expect(status).toBe(1);
  });
});
