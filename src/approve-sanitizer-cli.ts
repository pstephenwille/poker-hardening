import { createInterface } from "node:readline/promises";
import { APPROVALS_FILE } from "./sanitizers/approvals.ts";
import { approveSanitizer } from "./sanitizers/approve-sanitizer.ts";

async function askInTerminal(question: string): Promise<string> {
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return await terminal.question(question);
  } finally {
    terminal.close();
  }
}

async function runApproval(callerArguments: string[]): Promise<void> {
  const [directory, file, functionName] = callerArguments;
  if (!directory || !file || !functionName) {
    throw new Error(
      "Usage: pnpm approve-sanitizer <directory> <file> <function>",
    );
  }
  if (!process.stdin.isTTY) {
    throw new Error("A person has to run this in a terminal");
  }
  const isApproved = await approveSanitizer({
    directory,
    file,
    functionName,
    approvalsFile: APPROVALS_FILE,
    askPerson: askInTerminal,
  });
  console.log(
    isApproved
      ? `Approved. Commit ${APPROVALS_FILE} to keep it.`
      : "Nothing was approved.",
  );
}

try {
  await runApproval(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
