import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import { temporaryFolder } from "./testing/temporary-folder.ts";

function runCli(...callerArguments: string[]) {
  return spawnSync("node", ["src/cli.ts", ...callerArguments], {
    encoding: "utf8",
  });
}

describe("The scan command", () => {
  test("prints the three counts and where the report is", () => {
    const codebase = temporaryFolder({
      "tsconfig.json": "{}",
      "main.ts": "export const greeting = 'hello';",
    });

    const { status, stdout } = runCli(codebase);

    expect(stdout).toMatch(
      /^Findings: 0\nCleared: 0\nUnjudged: 0\nReport: .*report\.sarif\n$/,
    );
    expect(status).toBe(0);
  });

  test("explains how to use it when no directory is given", () => {
    const { status, stderr } = runCli();

    expect(stderr).toContain("Usage: pnpm scan <directory>");
    expect(status).toBe(1);
  });

  test("prints a problem without a stack trace, and fails", () => {
    const emptyFolder = temporaryFolder();

    const { status, stderr } = runCli(emptyFolder);

    expect(stderr).toBe(`No tsconfig.json in ${emptyFolder}\n`);
    expect(status).toBe(1);
  });
});
