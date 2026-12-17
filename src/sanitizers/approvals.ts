import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Project } from "ts-morph";
import * as zod from "zod";
import type { RecognizedSanitizer } from "../extract/recognized-sanitizers.ts";
import { codeFingerprintOf, findFunctionNamed } from "./named-function.ts";

export const APPROVALS_FILE = "recognized-sanitizers.json";

const ApprovalEntry = zod.strictObject({
  codebase: zod.string(),
  file: zod.string(),
  functionName: zod.string(),
  sinkKind: zod.literal("open-redirect"),
  codeFingerprint: zod.string(),
  approvedOn: zod.iso.date(),
});

export type Approval = zod.infer<typeof ApprovalEntry>;

interface CheckedApprovals {
  recognized: RecognizedSanitizer[];
  lapsed: Approval[];
}

export function readApprovals(path: string): Approval[] {
  if (!existsSync(path)) {
    return [];
  }
  try {
    return zod
      .array(ApprovalEntry)
      .parse(JSON.parse(readFileSync(path, "utf8")));
  } catch (error) {
    throw new Error(`${basename(path)} is not a valid list of approvals`, {
      cause: error,
    });
  }
}

export function codebaseName(root: string): string | undefined {
  const path = join(root, "package.json");
  return existsSync(path)
    ? JSON.parse(readFileSync(path, "utf8")).name
    : undefined;
}

export function checkApprovals(
  approvals: Approval[],
  codebase: Project,
  root: string,
): CheckedApprovals {
  const name = codebaseName(root);
  const checked: CheckedApprovals = { recognized: [], lapsed: [] };
  for (const approval of approvals) {
    if (approval.codebase !== name) {
      continue;
    }
    const sanitizer = findFunctionNamed(
      approval.functionName,
      approval.file,
      codebase,
      root,
    );
    const isUnchanged =
      sanitizer !== undefined &&
      codeFingerprintOf(sanitizer, root) === approval.codeFingerprint;
    if (isUnchanged) {
      checked.recognized.push({ sanitizer, kind: approval.sinkKind });
    } else {
      checked.lapsed.push(approval);
    }
  }
  return checked;
}
