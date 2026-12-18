import { useEffect, useRef } from "react";

const THEME_LABELS = new Map([
  ["dark", "<strong>Dark</strong>"],
  ["light", "<strong>Light</strong>"],
]);

export function ThemeLabel() {
  const label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (label.current) {
      label.current.innerHTML = THEME_LABELS.get("dark") ?? "";
    }
  }, []);
  return <span ref={label} />;
}
