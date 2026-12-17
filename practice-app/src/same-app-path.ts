const HOME = "/";
const APP_ORIGIN = "https://app.invalid";

export function sameAppPath(path: string | undefined): string {
  if (!path?.startsWith("/")) {
    return HOME;
  }
  const resolved = URL.parse(path, APP_ORIGIN);
  if (resolved?.origin !== APP_ORIGIN || resolved.pathname.startsWith("//")) {
    return HOME;
  }
  return resolved.pathname + resolved.search + resolved.hash;
}
