import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import { temporaryFolder } from "./testing/temporary-folder.ts";
import { testDatabaseUrl } from "./testing/test-database.ts";

const NOTHING_LISTENS = "postgres://scanner:secret@127.0.0.1:1/scans";

function runCli(databaseUrl: string, ...callerArguments: string[]) {
  return spawnSync("node", ["src/cli.ts", ...callerArguments], {
    encoding: "utf8",
    env: { ...process.env, POKER_HARDENING_DATABASE_URL: databaseUrl },
  });
}

function codebaseWithNothingToReport(): string {
  return temporaryFolder({
    "tsconfig.json": "{}",
    "main.ts": "export const greeting = 'hello';",
  });
}

describe("The scan command", () => {
  test("prints the three counts and where the report is", async () => {
    const { status, stdout } = runCli(
      await testDatabaseUrl(),
      codebaseWithNothingToReport(),
    );

    expect(stdout).toMatch(
      /^Findings: 0\nCleared: 0\nUnjudged: 0\nReused verdicts: 0\nNo earlier scan of this codebase to compare with\.\nReport: .*report\.sarif\n$/,
    );
    expect(status).toBe(0);
  });

  test("explains how to use it when no directory is given", () => {
    const { status, stderr } = runCli(NOTHING_LISTENS);

    expect(stderr).toContain("Usage: pnpm scan <directory>");
    expect(status).toBe(1);
  });

  test("prints a problem without a stack trace, and fails", async () => {
    const emptyFolder = temporaryFolder();

    const { status, stderr } = runCli(await testDatabaseUrl(), emptyFolder);

    expect(stderr).toBe(`No tsconfig.json in ${emptyFolder}\n`);
    expect(status).toBe(1);
  });

  test("says how to start the database when it isn't running, and fails", () => {
    const { status, stderr } = runCli(
      NOTHING_LISTENS,
      codebaseWithNothingToReport(),
    );

    expect(stderr).toMatch(
      /^Cannot reach the database at 127\.0\.0\.1:1\/scans .*Start it with: docker compose up -d\n$/,
    );
    expect(status).toBe(1);
  });
});
