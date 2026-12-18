import { useSearchParams } from "react-router";
import { Banner } from "./banner.tsx";

export function ProfileBio() {
  const [searchParams] = useSearchParams();
  const bio = searchParams.get("bio") ?? "";
  return <Banner html={bio} />;
}
