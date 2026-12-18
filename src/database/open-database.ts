import pg from "pg";
import { applyMigrations, MIGRATIONS_FOLDER } from "./apply-migrations.ts";

export const COMPOSE_DATABASE_URL =
  "postgres://poker_hardening:poker_hardening@localhost:5433/poker_hardening";

const SECONDS_TO_WAIT_FOR_CONNECTION = 5;

export function databaseUrl(environment: NodeJS.ProcessEnv): string {
  return environment.POKER_HARDENING_DATABASE_URL ?? COMPOSE_DATABASE_URL;
}

function addressWithoutPassword(url: string): string {
  const { hostname, port, pathname } = new URL(url);
  return `${hostname}:${port}${pathname}`;
}

async function checkReachable(database: pg.Pool, url: string): Promise<void> {
  try {
    await database.query("select 1");
  } catch (error) {
    await database.end();
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Cannot reach the database at ${addressWithoutPassword(url)} (${reason}). Start it with: docker compose up -d`,
      { cause: error },
    );
  }
}

/** Pending migrations are applied here, so every caller sees the tables in their current form. */
export async function openDatabase(url: string): Promise<pg.Pool> {
  const database = new pg.Pool({
    connectionString: url,
    connectionTimeoutMillis: SECONDS_TO_WAIT_FOR_CONNECTION * 1000,
  });
  await checkReachable(database, url);
  await applyMigrations(database, MIGRATIONS_FOLDER);
  return database;
}
