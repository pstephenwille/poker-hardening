import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { text } from "node:stream/consumers";
import * as zod from "zod";
import { ANSWER_JSON_SCHEMA } from "./answer.ts";
import type { Prompt } from "./prompt.ts";

export const JUDGE_MODEL = "claude-opus-5-5";
const JUDGE_EFFORT = "high";

const PrintedResponse = zod.object({
  is_error: zod.boolean(),
  subtype: zod.string(),
  stop_reason: zod.string().nullish(),
  result: zod.string().optional(),
  structured_output: zod.unknown().optional(),
  modelUsage: zod.record(zod.string(), zod.unknown()),
});

export interface ClaudeResponse {
  isError: boolean;
  subtype: string;
  stopReason: string | null;
  message: string;
  answer: unknown;
  models: string[];
}

export type AskClaude = (prompt: Prompt) => Promise<ClaudeResponse>;

/**
 * The judge should see only what the scanner gives it, so tools, personal settings and
 * connected services are all turned off.
 */
function flagsFor(instructions: string, model: string): string[] {
  return [
    "--print",
    "--safe-mode",
    "--strict-mcp-config",
    "--no-session-persistence",
    "--tools",
    "",
    "--model",
    model,
    "--effort",
    JUDGE_EFFORT,
    "--system-prompt",
    instructions,
    "--json-schema",
    ANSWER_JSON_SCHEMA,
    "--output-format",
    "json",
  ];
}

/** A program that stops before reading its input explains why in its own output. */
function ignoreEarlyExit(error: NodeJS.ErrnoException): void {
  if (error.code !== "EPIPE") {
    throw error;
  }
}

async function outputOf(
  command: string,
  flags: string[],
  input: string,
): Promise<string> {
  const program = spawn(command, flags, { cwd: tmpdir() });
  const started = new Promise<void>((resolve, reject) => {
    program.once("spawn", resolve);
    program.once("error", (error: NodeJS.ErrnoException) =>
      reject(
        error.code === "ENOENT"
          ? new Error("Claude Code is not installed, or not on the PATH")
          : error,
      ),
    );
  });
  await started;
  program.stdin.on("error", ignoreEarlyExit);
  program.stdin.end(input);
  const [output, errors] = await Promise.all([
    text(program.stdout),
    text(program.stderr),
  ]);
  return output || errors;
}

function parseResponse(output: string) {
  try {
    return PrintedResponse.parse(JSON.parse(output));
  } catch (error) {
    throw new Error(`Claude Code gave an unexpected response:\n${output}`, {
      cause: error,
    });
  }
}

export async function askClaudeCode(
  { instructions, question }: Prompt,
  command = "claude",
): Promise<ClaudeResponse> {
  const output = await outputOf(
    command,
    flagsFor(instructions, JUDGE_MODEL),
    question,
  );
  const response = parseResponse(output);
  return {
    isError: response.is_error,
    subtype: response.subtype,
    stopReason: response.stop_reason ?? null,
    message: response.result ?? "",
    answer: response.structured_output,
    models: Object.keys(response.modelUsage),
  };
}

/**
 * Everything Claude Code is given goes into the fingerprint, so that a stored verdict is
 * reused only for the very same question.
 */
export function questionFingerprintOf(
  { instructions, question }: Prompt,
  model: string = JUDGE_MODEL,
): string {
  const everythingSent = JSON.stringify([
    flagsFor(instructions, model),
    question,
  ]);
  return createHash("sha256").update(everythingSent).digest("hex");
}
