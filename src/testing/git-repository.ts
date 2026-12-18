import { execFileSync } from "node:child_process";
import { temporaryFolder } from "./temporary-folder.ts";

export function git(folder: string, ...gitArguments: string[]): string {
  return execFileSync("git", gitArguments, {
    cwd: folder,
    encoding: "utf8",
  }).trim();
}

export function committedRepository(files: Record<string, string>): string {
  const repository = temporaryFolder(files);
  git(repository, "init", "--quiet");
  git(repository, "add", ".");
  git(
    repository,
    "-c",
    "user.name=Scanner",
    "-c",
    "user.email=scanner@example.com",
    "commit",
    "--quiet",
    "--message",
    "First",
  );
  return repository;
}
