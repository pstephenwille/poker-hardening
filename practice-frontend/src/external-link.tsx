import { useSearchParams } from "react-router";

export function ExternalLink() {
  const [searchParams] = useSearchParams();
  return <a href={searchParams.get("site") ?? "/"}>Visit the site</a>;
}
