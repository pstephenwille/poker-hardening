import Anthropic from "@anthropic-ai/sdk";

interface StandInAnswer {
  status?: number;
  stop_reason?: string;
  stop_details?: { type: "refusal"; category: string | null };
  text?: string;
}

interface SentRequest {
  model: string;
  system: string;
  messages: { content: string }[];
  output_config: { effort: string };
}

/**
 * The real SDK runs against a canned network response, so its own parsing and error
 * types are tested too.
 */
export function claudeThatAnswers(
  usualAnswer: StandInAnswer,
  firstAnswer: StandInAnswer = usualAnswer,
) {
  const requests: SentRequest[] = [];
  const client = new Anthropic({
    apiKey: "stand-in",
    maxRetries: 0,
    fetch: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      const answer = requests.length === 1 ? firstAnswer : usualAnswer;
      const status = answer.status ?? 200;
      const body =
        status === 200
          ? {
              id: "msg_stand_in",
              type: "message",
              role: "assistant",
              model: "claude-opus-5-5",
              content:
                answer.text === undefined
                  ? []
                  : [{ type: "text", text: answer.text, citations: null }],
              stop_reason: answer.stop_reason ?? "end_turn",
              stop_details: answer.stop_details ?? null,
              stop_sequence: null,
              usage: { input_tokens: 1, output_tokens: 1 },
            }
          : { type: "error", error: { type: "error", message: "stand-in" } };
      return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    },
  });
  return { client, requests };
}
