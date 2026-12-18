import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type pg from "pg";

export const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../../migrations", import.meta.url),
);

const CREATE_SCHEMA_MIGRATIONS = `create table if not exists schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
)`;

const MIGRATIONS_LOCK = "hashtext('poker-hardening migrations')";

function migrationsIn(folder: string): string[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

async function appliedMigrations(client: pg.PoolClient): Promise<Set<string>> {
  const { rows } = await client.query<{ name: string }>(
    "select name from schema_migrations",
  );
  return new Set(rows.map((row) => row.name));
}

async function applyMigration(
  client: pg.PoolClient,
  folder: string,
  name: string,
): Promise<void> {
  await client.query("begin");
  try {
    await client.query(readFileSync(join(folder, name), "utf8"));
    await client.query("insert into schema_migrations (name) values ($1)", [
      name,
    ]);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Migration ${name} failed: ${reason}`, { cause: error });
  }
}

/**
 * The lock makes a second scan that starts at the same moment wait, instead of applying
 * the same migration twice.
 */
export async function applyMigrations(
  database: pg.Pool,
  folder: string,
): Promise<string[]> {
  const client = await database.connect();
  try {
    await client.query(`select pg_advisory_lock(${MIGRATIONS_LOCK})`);
    await client.query(CREATE_SCHEMA_MIGRATIONS);
    const applied = await appliedMigrations(client);
    const pending = migrationsIn(folder).filter((name) => !applied.has(name));
    for (const name of pending) {
      await applyMigration(client, folder, name);
    }
    return pending;
  } finally {
    await client.query(`select pg_advisory_unlock(${MIGRATIONS_LOCK})`);
    client.release();
  }
}
