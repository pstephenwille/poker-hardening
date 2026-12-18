import { useSearchParams } from "react-router";
import { localPath } from "./local-path.ts";

export function ResumeReading() {
  const [searchParams] = useSearchParams();
  const chapter = searchParams.get("chapter") ?? "/";
  return (
    <button
      type="button"
      onClick={() => window.location.replace(localPath(chapter))}
    >
      Resume
    </button>
  );
}
