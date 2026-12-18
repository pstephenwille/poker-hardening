import { useSearchParams } from "react-router";
import { tidyText } from "./tidy-text.ts";

export function SearchSummary() {
  const [searchParams] = useSearchParams();
  return <p>Results for {tidyText(searchParams.get("q") ?? "")}</p>;
}
