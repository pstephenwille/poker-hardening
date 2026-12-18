import { randomUUID } from "node:crypto";
import pg from "pg";
import { inject, onTestFinished } from "vitest";
import { TEMPLATE_DATABASE } from "./postgres-container.ts";

async function copyTemplate(postgresUrl: string, name: string): Promise<void> {
  const client = new pg.Client(postgresUrl);
  await client.connect();
  try {
    await client.query(`create database ${name} template ${TEMPLATE_DATABASE}`);
  } finally {
    await client.end();
  }
}

/** Each test gets its own database, so tests can run in any order and at once. */
export async function testDatabase(): Promise<pg.Pool> {
  const postgresUrl = inject("postgresUrl");
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  await copyTemplate(postgresUrl, name);
  const databaseUrl = new URL(postgresUrl);
  databaseUrl.pathname = `/${name}`;
  const database = new pg.Pool({ connectionString: databaseUrl.toString() });
  onTestFinished(() => database.end());
  return database;
}
