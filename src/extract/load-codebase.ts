import { existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  type ExportDeclaration,
  type ImportDeclaration,
  Project,
  type SourceFile,
} from "ts-morph";

function isResolved(declaration: ImportDeclaration | ExportDeclaration) {
  return (
    declaration.getModuleSpecifierSourceFile() !== undefined ||
    declaration.getModuleSpecifier()?.getSymbol() !== undefined
  );
}

function bringsInValues(declaration: ImportDeclaration): boolean {
  return declaration.getImportClause() !== undefined;
}

function unresolvedImports(file: SourceFile): string[] {
  const imports = file.getImportDeclarations().filter(bringsInValues);
  const reExports = file
    .getExportDeclarations()
    .filter((declaration) => declaration.hasModuleSpecifier());
  return [...imports, ...reExports]
    .filter((declaration) => !isResolved(declaration))
    .map((declaration) => declaration.getModuleSpecifierValue() ?? "");
}

/**
 * Types decide which calls are sources and sinks, so an unresolved import would make
 * candidates disappear without any warning. Loading fails instead.
 */
export function loadCodebase(directory: string): Project {
  const root = resolve(directory);
  const tsConfigFilePath = join(root, "tsconfig.json");
  if (!existsSync(tsConfigFilePath)) {
    throw new Error(`No tsconfig.json in ${root}`);
  }
  const project = new Project({ tsConfigFilePath });
  const files = project.getSourceFiles();
  if (files.length === 0) {
    throw new Error(`${tsConfigFilePath} matches no source files`);
  }
  const problems = files.flatMap((file) =>
    unresolvedImports(file).map(
      (specifier) => `"${specifier}" in ${relative(root, file.getFilePath())}`,
    ),
  );
  if (problems.length > 0) {
    throw new Error(
      `Cannot resolve these imports. Are the dependencies installed?\n${problems.join("\n")}`,
    );
  }
  return project;
}
