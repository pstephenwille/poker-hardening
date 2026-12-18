import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";

describe("The compare command", () => {
  test("explains how to use it when no directory is given", () => {
    const { status, stderr } = spawnSync("node", ["src/compare-cli.ts"], {
      encoding: "utf8",
    });

    expect(stderr).toBe(
      "Usage: pnpm compare <directory> [--codeql-report <file>]\n",
    );
    expect(status).toBe(1);
  });
});
