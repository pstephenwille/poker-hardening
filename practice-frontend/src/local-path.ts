const HOME = "/";

export function localPath(path: string): string {
  const resolved = new URL(path, window.location.origin);
  if (resolved.origin !== window.location.origin) {
    return HOME;
  }
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}
