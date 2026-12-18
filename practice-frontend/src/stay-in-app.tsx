import { useSearchParams } from "react-router";
import { localPath } from "./local-path.ts";

export function StayInApp() {
  const [searchParams] = useSearchParams();
  const next = searchParams.get("next") ?? "/";
  return (
    <button
      type="button"
      onClick={() => window.location.replace(localPath(next))}
    >
      Continue
    </button>
  );
}
