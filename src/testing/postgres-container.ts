import { PostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";
import type { TestProject } from "vitest/node";

const POSTGRES_IMAGE = "pgvector/pgvector:1.0.0-pg18";

export const TEMPLATE_DATABASE = "template_for_tests";

declare module "vitest" {
  export interface ProvidedContext {
    postgresUrl: string;
  }
}

async function createTemplate(postgresUrl: string): Promise<void> {
  const client = new pg.Client(postgresUrl);
  await client.connect();
  try {
    await client.query(`create database ${TEMPLATE_DATABASE}`);
  } finally {
    await client.end();
  }
}

/** One container serves the whole test run, because starting one takes seconds. */
export default async function startPostgres(project: TestProject) {
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
  const postgresUrl = container.getConnectionUri();
  await createTemplate(postgresUrl);
  project.provide("postgresUrl", postgresUrl);
  return async () => {
    await container.stop();
  };
}
