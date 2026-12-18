import { useSearchParams } from "react-router";

export function ContinueButton() {
  const [searchParams] = useSearchParams();
  const next = searchParams.get("next") ?? "/";
  return (
    <button type="button" onClick={() => window.location.assign(next)}>
      Continue
    </button>
  );
}
