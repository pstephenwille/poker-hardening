import { chmodSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { askClaudeCode } from "./ask-claude-code.ts";

const PROMPT = {
  instructions: "Review this code.",
  question: "Is it a vulnerability?",
};

const RESPONSE = {
  is_error: false,
  subtype: "success",
  stop_reason: "tool_use",
  result: "done",
  structured_output: { reasoning: "Any site.", severity: "low" },
  modelUsage: { "claude-opus-5-5": { outputTokens: 10 } },
};

function programThatPrints(output: string, exitCode = 0) {
  const folder = temporaryFolder({
    claude: `#!/usr/bin/env node
      const { readFileSync, writeFileSync } = require("node:fs");
      const received = { flags: process.argv.slice(2), question: readFileSync(0, "utf8"), folder: process.cwd() };
      writeFileSync(__dirname + "/received.json", JSON.stringify(received));
      process.stdout.write(${JSON.stringify(output)});
      process.exitCode = ${exitCode};
    `,
  });
  const command = join(folder, "claude");
  chmodSync(command, 0o755);
  return {
    command,
    received: () =>
      JSON.parse(readFileSync(join(folder, "received.json"), "utf8")),
  };
}

describe("Asking Claude Code a question", () => {
  test("returns its answer, how it ended and which models took part", async () => {
    const { command } = programThatPrints(JSON.stringify(RESPONSE));

    expect(await askClaudeCode(PROMPT, command)).toEqual({
      isError: false,
      subtype: "success",
      stopReason: "tool_use",
      message: "done",
      answer: { reasoning: "Any site.", severity: "low" },
      models: ["claude-opus-5-5"],
    });
  });

  test("sends the question and our instructions, with the model and effort set", async () => {
    const { command, received } = programThatPrints(JSON.stringify(RESPONSE));

    await askClaudeCode(PROMPT, command);

    const { flags, question } = received();
    expect(question).toBe("Is it a vulnerability?");
    const flagValue = (flag: string) => flags[flags.indexOf(flag) + 1];
    expect(flagValue("--system-prompt")).toBe("Review this code.");
    expect(flagValue("--model")).toBe("claude-opus-5-5");
    expect(flagValue("--effort")).toBe("high");
  });

  test("describes the answer in JSON Schema draft 7, the version Claude Code accepts", async () => {
    const { command, received } = programThatPrints(JSON.stringify(RESPONSE));

    await askClaudeCode(PROMPT, command);

    const { flags } = received();
    const schema = JSON.parse(flags[flags.indexOf("--json-schema") + 1]);
    expect(schema.$schema).toBe("http://json-schema.org/draft-07/schema#");
    expect(schema.required).toEqual(["reasoning", "severity", "sanitizer"]);
  });

  test("gives Claude no tools, no personal settings and no project to look at", async () => {
    const { command, received } = programThatPrints(JSON.stringify(RESPONSE));

    await askClaudeCode(PROMPT, command);

    const { flags, folder } = received();
    expect(flags[flags.indexOf("--tools") + 1]).toBe("");
    expect(flags).toContain("--safe-mode");
    expect(flags).toContain("--strict-mcp-config");
    expect(folder).toBe(realpathSync(tmpdir()));
  });

  test("returns an error that Claude Code reports, although it exits with a failure", async () => {
    const notSignedIn = {
      ...RESPONSE,
      is_error: true,
      result: "Not logged in",
      structured_output: undefined,
    };
    const { command } = programThatPrints(JSON.stringify(notSignedIn), 1);

    expect(await askClaudeCode(PROMPT, command)).toMatchObject({
      isError: true,
      message: "Not logged in",
      answer: undefined,
    });
  });
});

describe("When Claude Code does not work, asking fails", () => {
  test("saying that it is not installed", async () => {
    const missing = join(temporaryFolder(), "claude");

    await expect(askClaudeCode(PROMPT, missing)).rejects.toThrow(
      "Claude Code is not installed",
    );
  });

  test("showing what it printed instead of a response", async () => {
    const { command } = programThatPrints("Segmentation fault", 1);

    await expect(askClaudeCode(PROMPT, command)).rejects.toThrow(
      /unexpected response[\s\S]*Segmentation fault/,
    );
  });
});
