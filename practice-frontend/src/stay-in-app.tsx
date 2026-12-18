import { useSearchParams } from "react-router";
import { sameOriginAddress } from "./same-origin.ts";

export function StayInApp() {
  const [searchParams] = useSearchParams();
  const next = searchParams.get("next") ?? "/";
  return (
    <button
      type="button"
      onClick={() => window.location.replace(sameOriginAddress(next))}
    >
      Continue
    </button>
  );
}
