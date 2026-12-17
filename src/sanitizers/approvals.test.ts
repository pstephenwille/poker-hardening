import { describe, expect, test } from "vitest";
import { loadCodebase } from "../extract/load-codebase.ts";
import {
  approvalsFileIn,
  SANITIZER_FILE,
  SANITIZER_NAME,
  sanitizerApp,
} from "../testing/sanitizer-app.ts";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { type Approval, checkApprovals, readApprovals } from "./approvals.ts";
import {
  codeFingerprintOf,
  findFunctionNamed,
  nameOf,
} from "./named-function.ts";

function approvalOfOriginalCode(): Approval {
  const folder = sanitizerApp();
  const sanitizer = findFunctionNamed(
    SANITIZER_NAME,
    SANITIZER_FILE,
    loadCodebase(folder),
    folder,
  );
  if (!sanitizer) {
    throw new Error(`${SANITIZER_NAME} was not found`);
  }
  return {
    codebase: "example-app",
    file: SANITIZER_FILE,
    functionName: SANITIZER_NAME,
    sinkKind: "open-redirect",
    codeFingerprint: codeFingerprintOf(sanitizer, folder),
    approvedOn: "2026-12-17",
  };
}

function checkAgainst(folder: string, approval = approvalOfOriginalCode()) {
  const { recognized, lapsed } = checkApprovals(
    [approval],
    loadCodebase(folder),
    folder,
  );
  return {
    recognized: recognized.map(({ sanitizer }) => nameOf(sanitizer)),
    lapsed: lapsed.map(({ functionName }) => functionName),
  };
}

const APPLIES = { recognized: [SANITIZER_NAME], lapsed: [] };
const LAPSED = { recognized: [], lapsed: [SANITIZER_NAME] };

describe("An approval applies while the code is what a person approved", () => {
  test("when nothing changed", () => {
    expect(checkAgainst(sanitizerApp())).toEqual(APPLIES);
  });

  test("when the function only moved down in its file", () => {
    const moved = sanitizerApp((code) => `\n\n\n${code}`);

    expect(checkAgainst(moved)).toEqual(APPLIES);
  });
});

describe("An approval lapses when the code it covers changes", () => {
  test.each([
    ["the function was edited", "? path : HOME", "? path.trim() : HOME"],
    ["a helper it uses was edited", ' && path[1] !== "/"', ""],
    ["a constant it uses was edited", 'HOME = "/"', 'HOME = "//"'],
    ["the function is gone", "function localPath", "function renamedPath"],
  ])("when %s", (_change, original, replacement) => {
    const edited = sanitizerApp((code) => code.replace(original, replacement));

    expect(checkAgainst(edited)).toEqual(LAPSED);
  });

  test("when the whole file is gone", () => {
    const approval = { ...approvalOfOriginalCode(), file: "src/gone.ts" };

    expect(checkAgainst(sanitizerApp(), approval)).toEqual(LAPSED);
  });
});

describe("An approval for another codebase", () => {
  test("neither applies nor counts as lapsed", () => {
    const approval = { ...approvalOfOriginalCode(), codebase: "other-app" };

    expect(checkAgainst(sanitizerApp(), approval)).toEqual({
      recognized: [],
      lapsed: [],
    });
  });
});

describe("Reading the list of approvals", () => {
  test("gives every approval in the file", () => {
    const approval = approvalOfOriginalCode();
    const folder = temporaryFolder({
      "recognized-sanitizers.json": JSON.stringify([approval]),
    });

    expect(readApprovals(approvalsFileIn(folder))).toEqual([approval]);
  });

  test("gives none when there is no file yet", () => {
    expect(readApprovals(approvalsFileIn(temporaryFolder()))).toEqual([]);
  });

  test("fails when an entry is incomplete, naming the file", () => {
    const folder = temporaryFolder({
      "recognized-sanitizers.json": '[{ "functionName": "localPath" }]',
    });

    expect(() => readApprovals(approvalsFileIn(folder))).toThrow(
      "recognized-sanitizers.json is not a valid list of approvals",
    );
  });
});
