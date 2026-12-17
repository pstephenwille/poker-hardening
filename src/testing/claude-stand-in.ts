import type { AskClaude, ClaudeResponse } from "../judge/ask-claude-code.ts";
import type { Prompt } from "../judge/prompt.ts";

export const JUDGED_A_FINDING: ClaudeResponse = {
  isError: false,
  subtype: "success",
  stopReason: "tool_use",
  message: "",
  answer: {
    reasoning: "Any site is accepted.",
    severity: "medium",
    sanitizer: null,
  },
  models: ["claude-opus-5-5"],
};

export const DECLINED: ClaudeResponse = {
  ...JUDGED_A_FINDING,
  stopReason: "refusal",
  message: "I can't help with that.",
  answer: undefined,
};

export const NOT_SIGNED_IN: ClaudeResponse = {
  ...JUDGED_A_FINDING,
  isError: true,
  stopReason: "stop_sequence",
  message: "Not logged in · Please run /login",
  answer: undefined,
  models: [],
};

export function claudeThatAnswers(
  usualResponse: ClaudeResponse,
  firstResponse: ClaudeResponse = usualResponse,
) {
  const prompts: Prompt[] = [];
  const askClaude: AskClaude = async (prompt) => {
    prompts.push(prompt);
    return prompts.length === 1 ? firstResponse : usualResponse;
  };
  return { askClaude, prompts };
}
