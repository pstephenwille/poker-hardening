import { randomUUID } from "node:crypto";
import pg from "pg";
import { inject, onTestFinished } from "vitest";
import {
  EMPTY_TEMPLATE,
  MIGRATED_TEMPLATE,
  urlOfDatabase,
} from "./postgres-container.ts";

async function copyTemplate(postgresUrl: string, template: string) {
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const client = new pg.Client(postgresUrl);
  await client.connect();
  try {
    await client.query(`create database ${name} template ${template}`);
  } finally {
    await client.end();
  }
  return name;
}

async function urlOfCopy(template: string): Promise<string> {
  const postgresUrl = inject("postgresUrl");
  return urlOfDatabase(postgresUrl, await copyTemplate(postgresUrl, template));
}

async function databaseCopiedFrom(template: string): Promise<pg.Pool> {
  const database = new pg.Pool({ connectionString: await urlOfCopy(template) });
  onTestFinished(() => database.end());
  return database;
}

/** Each test gets its own database, so tests can run in any order and at once. */
export function testDatabase(): Promise<pg.Pool> {
  return databaseCopiedFrom(MIGRATED_TEMPLATE);
}

export function emptyTestDatabase(): Promise<pg.Pool> {
  return databaseCopiedFrom(EMPTY_TEMPLATE);
}

export function emptyTestDatabaseUrl(): Promise<string> {
  return urlOfCopy(EMPTY_TEMPLATE);
}

export function testDatabaseUrl(): Promise<string> {
  return urlOfCopy(MIGRATED_TEMPLATE);
}
