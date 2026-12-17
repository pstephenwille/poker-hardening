import { Project, SyntaxKind } from "ts-morph";
import type { Flow } from "../extract/flow.ts";

const MARKERS = `
  declare function input(): any;
  declare function output(value: unknown): void;
`;

/**
 * Says whether the value of `input()` can reach the argument of `output(...)`.
 * The markers live in a declaration file, so they count as code outside the codebase.
 */
export function inputReachesOutput(
  files: Record<string, string>,
  findFlows: (project: Project) => Flow[],
): boolean {
  const project = new Project({
    useInMemoryFileSystem: true,
    compilerOptions: { strict: true, allowImportingTsExtensions: true },
  });
  project.createSourceFile("markers.d.ts", MARKERS);
  for (const [name, code] of Object.entries(files)) {
    project.createSourceFile(name, code);
  }
  const calls = project
    .getSourceFiles()
    .flatMap((file) => file.getDescendantsOfKind(SyntaxKind.CallExpression));
  const callsTo = (name: string) =>
    calls.filter((call) => call.getExpression().getText() === name);
  const outputs = callsTo("output").flatMap((call) => call.getArguments());

  const flows = findFlows(project);
  const reached = new Set(callsTo("input").map((call) => call as object));
  for (const place of reached) {
    for (const flow of flows) {
      if (flow.from === place) {
        reached.add(flow.to);
      }
    }
  }
  return outputs.some((argument) => reached.has(argument));
}
