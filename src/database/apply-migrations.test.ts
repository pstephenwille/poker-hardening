import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type pg from "pg";
import { describe, expect, test } from "vitest";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { emptyTestDatabase } from "../testing/test-database.ts";
import { applyMigrations, MIGRATIONS_FOLDER } from "./apply-migrations.ts";

const CREATE_PLAYERS = "create table players (name text not null);";
const ADD_SEAT = "alter table players add column seat integer;";

async function columnsOf(database: pg.Pool, table: string): Promise<string[]> {
  const { rows } = await database.query<{ column_name: string }>(
    "select column_name from information_schema.columns where table_name = $1 order by ordinal_position",
    [table],
  );
  return rows.map((row) => row.column_name);
}

async function appliedMigrations(database: pg.Pool): Promise<string[]> {
  const { rows } = await database.query<{ name: string }>(
    "select name from schema_migrations order by name",
  );
  return rows.map((row) => row.name);
}

describe("Migrating a database", () => {
  describe("that is new", () => {
    test("applies every migration, in the order of their names", async () => {
      const database = await emptyTestDatabase();
      const migrations = temporaryFolder({
        "0002-add-seat.sql": ADD_SEAT,
        "0001-create-players.sql": CREATE_PLAYERS,
      });

      const applied = await applyMigrations(database, migrations);

      expect(applied).toEqual(["0001-create-players.sql", "0002-add-seat.sql"]);
      expect(await columnsOf(database, "players")).toEqual(["name", "seat"]);
    });

    test("ignores files that aren't SQL", async () => {
      const database = await emptyTestDatabase();
      const migrations = temporaryFolder({
        "0001-create-players.sql": CREATE_PLAYERS,
        "README.md": "Not a migration.",
      });

      expect(await applyMigrations(database, migrations)).toEqual([
        "0001-create-players.sql",
      ]);
    });
  });

  describe("that is up to date", () => {
    test("applies nothing", async () => {
      const database = await emptyTestDatabase();
      const migrations = temporaryFolder({
        "0001-create-players.sql": CREATE_PLAYERS,
      });
      await applyMigrations(database, migrations);

      expect(await applyMigrations(database, migrations)).toEqual([]);
    });
  });

  describe("after a migration was added", () => {
    test("applies only the new one", async () => {
      const database = await emptyTestDatabase();
      const migrations = temporaryFolder({
        "0001-create-players.sql": CREATE_PLAYERS,
      });
      await applyMigrations(database, migrations);
      writeFileSync(join(migrations, "0002-add-seat.sql"), ADD_SEAT);

      expect(await applyMigrations(database, migrations)).toEqual([
        "0002-add-seat.sql",
      ]);
      expect(await columnsOf(database, "players")).toEqual(["name", "seat"]);
    });
  });

  describe("from two scans at once", () => {
    test("applies each migration only once", async () => {
      const database = await emptyTestDatabase();
      const migrations = temporaryFolder({
        "0001-create-players.sql": CREATE_PLAYERS,
      });

      const results = await Promise.all([
        applyMigrations(database, migrations),
        applyMigrations(database, migrations),
      ]);

      expect(results.flat()).toEqual(["0001-create-players.sql"]);
    });
  });

  describe("when a migration fails", () => {
    const migrations = () =>
      temporaryFolder({
        "0001-create-players.sql": CREATE_PLAYERS,
        "0002-add-seat.sql": `${ADD_SEAT}\nselect * from tables_that_are_not_there;`,
      });

    test("says which one failed, and why", async () => {
      const database = await emptyTestDatabase();

      await expect(applyMigrations(database, migrations())).rejects.toThrow(
        /^Migration 0002-add-seat\.sql failed: relation "tables_that_are_not_there" does not exist$/,
      );
    });

    test("keeps the ones before it, and nothing of the one that failed", async () => {
      const database = await emptyTestDatabase();

      await expect(applyMigrations(database, migrations())).rejects.toThrow();

      expect(await appliedMigrations(database)).toEqual([
        "0001-create-players.sql",
      ]);
      expect(await columnsOf(database, "players")).toEqual(["name"]);
    });
  });

  describe("with this project's migrations", () => {
    test("creates the tables for verdicts and scans", async () => {
      const database = await emptyTestDatabase();

      await applyMigrations(database, MIGRATIONS_FOLDER);

      const { rows } = await database.query<{ table_name: string }>(
        "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
      );
      expect(rows.map((row) => row.table_name)).toEqual([
        "scan_results",
        "scans",
        "schema_migrations",
        "verdicts",
      ]);
    });
  });
});
