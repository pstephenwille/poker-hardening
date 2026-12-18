import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { commitOf } from "./commit-of.ts";
import { temporaryFolder } from "./testing/temporary-folder.ts";

function git(folder: string, ...gitArguments: string[]): string {
  return execFileSync("git", gitArguments, {
    cwd: folder,
    encoding: "utf8",
  }).trim();
}

function committedRepository(): string {
  const repository = temporaryFolder({
    "app/main.ts": "export const greeting = 'hello';",
    "docs/notes.md": "Notes.",
  });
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

describe("The commit of a scanned codebase", () => {
  describe("in a git working copy with nothing changed", () => {
    test("is the checked-out commit, with no uncommitted changes", () => {
      const repository = committedRepository();

      expect(commitOf(join(repository, "app"))).toEqual({
        sha: git(repository, "rev-parse", "HEAD"),
        hasUncommittedChanges: false,
      });
    });
  });

  describe("in a git working copy with changes", () => {
    test("has uncommitted changes when a file in the codebase was edited", () => {
      const repository = committedRepository();
      writeFileSync(
        join(repository, "app/main.ts"),
        "export const greeting = 'hi';",
      );

      expect(commitOf(join(repository, "app"))?.hasUncommittedChanges).toBe(
        true,
      );
    });

    test("has uncommitted changes when a file was added to the codebase", () => {
      const repository = committedRepository();
      writeFileSync(
        join(repository, "app/extra.ts"),
        "export const extra = 1;",
      );

      expect(commitOf(join(repository, "app"))?.hasUncommittedChanges).toBe(
        true,
      );
    });

    test("has none when only files outside the codebase changed", () => {
      const repository = committedRepository();
      writeFileSync(join(repository, "docs/notes.md"), "Other notes.");

      expect(commitOf(join(repository, "app"))?.hasUncommittedChanges).toBe(
        false,
      );
    });
  });

  describe("outside git", () => {
    test("is null", () => {
      expect(commitOf(temporaryFolder({ "main.ts": "" }))).toBeNull();
    });
  });
});
