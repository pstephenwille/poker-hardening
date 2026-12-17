import { join } from "node:path";
import { temporaryFolder } from "./temporary-folder.ts";

export const SANITIZER_FILE = "src/local-path.ts";
export const SANITIZER_NAME = "localPath";

const SANITIZER = `
  const HOME = "/";
  function isLocal(path: string) { return path.startsWith("/") && path[1] !== "/"; }
  export function localPath(path: string) { return isLocal(path) ? path : HOME; }
`;

export function sanitizerApp(changeCode = (code: string) => code): string {
  return temporaryFolder({
    "package.json": '{ "name": "example-app" }',
    "tsconfig.json": '{ "include": ["src"] }',
    [SANITIZER_FILE]: changeCode(SANITIZER),
    "src/main.ts":
      'import { localPath } from "./local-path";\nexport const destination = localPath("/lobby");',
  });
}

export const approvalsFileIn = (folder: string) =>
  join(folder, "recognized-sanitizers.json");
