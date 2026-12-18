import { useEffect, useRef } from "react";
import { escapeHtml } from "./escape-html.ts";

export function EscapedNote() {
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const text = new URLSearchParams(location.search).get("note") ?? "";
    if (note.current) {
      note.current.innerHTML = `<strong>Note:</strong> ${escapeHtml(text)}`;
    }
  }, []);
  return <p ref={note} />;
}
