import type { Place } from "../extract/place.ts";
import type { Evidence } from "../judge/evidence.ts";

function placeOnLine(line: number, text: string): Place {
  const endColumn = 1 + text.length;
  return {
    id: `src/app.ts:${line}:1-${line}:${endColumn}`,
    file: "src/app.ts",
    startLine: line,
    startColumn: 1,
    endLine: line,
    endColumn,
  };
}

/** A redirect straight to a query string value, the simplest candidate there is. */
export function exampleEvidence(): Evidence {
  const queryValue = 'context.req.query("next")';
  const destination = "next";
  const source = placeOnLine(2, queryValue);
  const sink = placeOnLine(3, destination);
  return {
    candidate: { kind: "open-redirect", source, sink, path: [source, sink] },
    steps: [
      { place: source, text: queryValue },
      { place: sink, text: destination },
    ],
    excerpts: [
      {
        file: "src/app.ts",
        startLine: 1,
        code: [
          "function leave(context) {",
          `  const next = ${queryValue};`,
          "  return context.redirect(next);",
          "}",
        ].join("\n"),
      },
    ],
  };
}
