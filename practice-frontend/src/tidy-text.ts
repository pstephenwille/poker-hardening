export function tidyText(text: string): string {
  return text.trim().replaceAll(/\s+/g, " ");
}
