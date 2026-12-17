import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { excerptsOf } from "../extract/excerpts.ts";
import { loadCodebase } from "../extract/load-codebase.ts";
import { type Approval, codebaseName, readApprovals } from "./approvals.ts";
import { codeFingerprintOf, findFunctionNamed } from "./named-function.ts";

const CONFIRMATION = "yes";
const ISO_DATE_LENGTH = "2026-12-17".length;

interface ApprovalRequest {
  directory: string;
  file: string;
  functionName: string;
  approvalsFile: string;
  askPerson: (question: string) => Promise<string>;
}

function isForSameFunction(one: Approval, other: Approval): boolean {
  return (
    one.codebase === other.codebase &&
    one.file === other.file &&
    one.functionName === other.functionName &&
    one.sinkKind === other.sinkKind
  );
}

function saveApproval(approval: Approval, approvalsFile: string): void {
  const otherApprovals = readApprovals(approvalsFile).filter(
    (existing) => !isForSameFunction(existing, approval),
  );
  writeFileSync(
    approvalsFile,
    `${JSON.stringify([...otherApprovals, approval], null, 2)}\n`,
  );
}

export async function approveSanitizer({
  directory,
  file,
  functionName,
  approvalsFile,
  askPerson,
}: ApprovalRequest): Promise<boolean> {
  const codebase = codebaseName(directory);
  if (!codebase) {
    throw new Error(`${directory} needs a package.json with a name`);
  }
  const sanitizer = findFunctionNamed(
    functionName,
    file,
    loadCodebase(directory),
    directory,
  );
  if (!sanitizer) {
    throw new Error(`There is no function named ${functionName} in ${file}`);
  }

  const code = excerptsOf([sanitizer], directory)
    .map((excerpt) => `${excerpt.file}:${excerpt.startLine}\n${excerpt.code}`)
    .join("\n\n");
  const reply = await askPerson(
    `${code}\n\nDoes ${functionName} make any value safe to redirect to? Redirects that use its result won't be reported again unless this code changes.\nType ${CONFIRMATION} to approve: `,
  );
  if (reply.trim() !== CONFIRMATION) {
    return false;
  }

  saveApproval(
    {
      codebase,
      file,
      functionName,
      sinkKind: "open-redirect",
      codeFingerprint: codeFingerprintOf(sanitizer, directory),
      approvedOn: new Date().toISOString().slice(0, ISO_DATE_LENGTH),
    },
    approvalsFile,
  );
  return true;
}
