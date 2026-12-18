import { useSearchParams } from "react-router";

export function Greeting() {
  const [searchParams] = useSearchParams();
  return <p>Hello, {searchParams.get("name")}</p>;
}
