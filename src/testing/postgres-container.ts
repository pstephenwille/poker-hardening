import { PostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";
import type { TestProject } from "vitest/node";
import {
  applyMigrations,
  MIGRATIONS_FOLDER,
} from "../database/apply-migrations.ts";

const POSTGRES_IMAGE = "pgvector/pgvector:1.0.0-pg18";

export const EMPTY_TEMPLATE = "template_empty";
export const MIGRATED_TEMPLATE = "template_migrated";

declare module "vitest" {
  export interface ProvidedContext {
    postgresUrl: string;
  }
}

export function urlOfDatabase(postgresUrl: string, name: string): string {
  const databaseUrl = new URL(postgresUrl);
  databaseUrl.pathname = `/${name}`;
  return databaseUrl.toString();
}

async function createTemplates(postgresUrl: string): Promise<void> {
  const client = new pg.Client(postgresUrl);
  await client.connect();
  try {
    await client.query(`create database ${EMPTY_TEMPLATE}`);
    await client.query(`create database ${MIGRATED_TEMPLATE}`);
  } finally {
    await client.end();
  }
  const migrated = new pg.Pool({
    connectionString: urlOfDatabase(postgresUrl, MIGRATED_TEMPLATE),
  });
  try {
    await applyMigrations(migrated, MIGRATIONS_FOLDER);
  } finally {
    await migrated.end();
  }
}

/** One container serves the whole test run, because starting one takes seconds. */
export default async function startPostgres(project: TestProject) {
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
  const postgresUrl = container.getConnectionUri();
  await createTemplates(postgresUrl);
  project.provide("postgresUrl", postgresUrl);
  return async () => {
    await container.stop();
  };
}
