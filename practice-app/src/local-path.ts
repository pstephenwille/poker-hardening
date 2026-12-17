const HOME = "/";

export function localPath(path: string | undefined): string {
  if (!path?.startsWith("/")) {
    return HOME;
  }
  return path;
}
