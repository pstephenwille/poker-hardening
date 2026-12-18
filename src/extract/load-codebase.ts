import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import {
  type ExportDeclaration,
  type ImportDeclaration,
  Project,
  type SourceFile,
  ts,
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

interface ConfigReference {
  path: string;
}

interface ConfigFile {
  files?: string[];
  include?: string[];
  references?: ConfigReference[];
}

function readConfig(tsConfigFilePath: string): ConfigFile {
  const { config, error } = ts.readConfigFile(
    tsConfigFilePath,
    ts.sys.readFile,
  );
  if (error) {
    throw new Error(
      `Cannot read ${tsConfigFilePath}: ${ts.flattenDiagnosticMessageText(error.messageText, "\n")}`,
    );
  }
  return config;
}

function referencedConfigPath(
  tsConfigFilePath: string,
  { path }: ConfigReference,
) {
  const referenced = resolve(dirname(tsConfigFilePath), path);
  return referenced.endsWith(".json")
    ? referenced
    : join(referenced, "tsconfig.json");
}

/** Vite's React template keeps tsconfig.json empty and lists the app's files in the configs it references. */
function configsToLoad(tsConfigFilePath: string): string[] {
  const { files, include, references = [] } = readConfig(tsConfigFilePath);
  const onlyReferencesOthers =
    files?.length === 0 && include === undefined && references.length > 0;
  if (!onlyReferencesOthers) {
    return [tsConfigFilePath];
  }
  const configs = references.map((reference) =>
    referencedConfigPath(tsConfigFilePath, reference),
  );
  for (const config of configs) {
    if (!existsSync(config)) {
      throw new Error(
        `tsconfig.json references ${config}, which doesn't exist`,
      );
    }
  }
  return configs;
}

function projectFrom(firstConfig: string, otherConfigs: string[]): Project {
  const project = new Project({ tsConfigFilePath: firstConfig });
  for (const config of otherConfigs) {
    project.addSourceFilesFromTsConfig(config);
  }
  return project;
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
  const [firstConfig = tsConfigFilePath, ...otherConfigs] =
    configsToLoad(tsConfigFilePath);
  const project = projectFrom(firstConfig, otherConfigs);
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
