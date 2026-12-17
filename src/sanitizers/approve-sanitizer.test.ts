import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { loadCodebase } from "../extract/load-codebase.ts";
import {
  approvalsFileIn,
  SANITIZER_FILE,
  SANITIZER_NAME,
  sanitizerApp,
} from "../testing/sanitizer-app.ts";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { checkApprovals, readApprovals } from "./approvals.ts";
import { approveSanitizer } from "./approve-sanitizer.ts";

const editedApp = () =>
  sanitizerApp((code) => code.replace("? path : HOME", "? path.trim() : HOME"));

function approveWithReply(reply: string, request = {}) {
  const shown: string[] = [];
  const directory = sanitizerApp();
  const approvalsFile = approvalsFileIn(temporaryFolder());
  const result = approveSanitizer({
    directory,
    file: SANITIZER_FILE,
    functionName: SANITIZER_NAME,
    approvalsFile,
    askPerson: async (question) => {
      shown.push(question);
      return reply;
    },
    ...request,
  });
  return { result, shown, approvalsFile, directory };
}

describe("A person approves a sanitizer by reading its code and typing yes", () => {
  test("they are shown the function and everything it uses", async () => {
    const { result, shown } = approveWithReply("yes");

    await result;

    expect(shown).toHaveLength(1);
    expect(shown[0]).toContain("export function localPath");
    expect(shown[0]).toContain("function isLocal");
    expect(shown[0]).toContain('const HOME = "/"');
  });

  test("after yes, the approval applies to that code", async () => {
    const { result, approvalsFile, directory } = approveWithReply("yes");

    expect(await result).toBe(true);

    const { recognized, lapsed } = checkApprovals(
      readApprovals(approvalsFile),
      loadCodebase(directory),
      directory,
    );
    expect(recognized).toHaveLength(1);
    expect(lapsed).toEqual([]);
  });

  test.each(["no", "", "y", "Yes please"])(
    "after %j, nothing is approved",
    async (reply) => {
      const { result, approvalsFile } = approveWithReply(reply);

      expect(await result).toBe(false);
      expect(existsSync(approvalsFile)).toBe(false);
    },
  );
});

describe("Approving a function again after its code changed", () => {
  test("replaces the old approval instead of adding a second one", async () => {
    const first = approveWithReply("yes");
    await first.result;
    const { approvalsFile } = first;
    const before = readApprovals(approvalsFile);

    await approveWithReply("yes", { approvalsFile, directory: editedApp() })
      .result;

    const after = readApprovals(approvalsFile);
    expect(after).toHaveLength(1);
    expect(after[0]?.codeFingerprint).not.toBe(before[0]?.codeFingerprint);
  });
});

describe("An approval that cannot be made fails before asking", () => {
  test("when the function is not in the file", async () => {
    const { result, shown } = approveWithReply("yes", {
      functionName: "missing",
    });

    await expect(result).rejects.toThrow(
      `There is no function named missing in ${SANITIZER_FILE}`,
    );
    expect(shown).toEqual([]);
  });

  test("when the codebase has no name to record", async () => {
    const directory = temporaryFolder({
      "tsconfig.json": "{}",
      [SANITIZER_FILE]: "export function localPath() {}",
    });

    await expect(approveWithReply("yes", { directory }).result).rejects.toThrow(
      "needs a package.json with a name",
    );
  });
});

describe("The approve-sanitizer command", () => {
  const runCommand = (...callerArguments: string[]) =>
    spawnSync("node", ["src/approve-sanitizer-cli.ts", ...callerArguments], {
      encoding: "utf8",
      input: "yes\n",
    });

  test("refuses to run when no person is at a terminal, even if yes is piped in", () => {
    const list = "recognized-sanitizers.json";
    const before = existsSync(list) && readFileSync(list, "utf8");

    const { status, stderr } = runCommand(
      sanitizerApp(),
      SANITIZER_FILE,
      SANITIZER_NAME,
    );

    expect(stderr).toContain("A person has to run this in a terminal");
    expect(status).toBe(1);
    expect(existsSync(list) && readFileSync(list, "utf8")).toBe(before);
  });

  test("explains how to use it when something is missing", () => {
    const { status, stderr } = runCommand(sanitizerApp());

    expect(stderr).toContain(
      "Usage: pnpm approve-sanitizer <directory> <file> <function>",
    );
    expect(status).toBe(1);
  });
});
