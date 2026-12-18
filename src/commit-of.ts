import { spawnSync } from "node:child_process";

export interface Commit {
  sha: string;
  hasUncommittedChanges: boolean;
}

function gitOutput(directory: string, gitArguments: string[]): string | null {
  const { error, status, stdout } = spawnSync("git", gitArguments, {
    cwd: directory,
    encoding: "utf8",
  });
  if (error) {
    throw new Error(`Cannot run git: ${error.message}`, { cause: error });
  }
  return status === 0 ? stdout.trim() : null;
}

/** Only changes inside the scanned directory count, because nothing else was scanned. */
export function commitOf(directory: string): Commit | null {
  const sha = gitOutput(directory, ["rev-parse", "HEAD"]);
  if (sha === null) {
    return null;
  }
  const changes = gitOutput(directory, ["status", "--porcelain", "--", "."]);
  return { sha, hasUncommittedChanges: Boolean(changes) };
}

/** Returns the directory's path from the top of its repository, ending in a slash, or "" at the top. */
export function pathWithinRepository(directory: string): string {
  return gitOutput(directory, ["rev-parse", "--show-prefix"]) ?? "";
}
