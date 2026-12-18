const HOME = "/";

export function sameOriginAddress(address: string): string {
  const resolved = new URL(address, window.location.origin);
  return resolved.origin === window.location.origin ? resolved.href : HOME;
}
