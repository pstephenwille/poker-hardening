import { useEffect, useRef } from "react";
import { escapeAngles } from "./escape-html.ts";

export function PhotoCaption() {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const caption = new URLSearchParams(location.search).get("caption") ?? "";
    frame.current?.insertAdjacentHTML(
      "beforeend",
      `<img src="/photo.jpg" alt="${escapeAngles(caption)}">`,
    );
  }, []);
  return <div ref={frame} />;
}
