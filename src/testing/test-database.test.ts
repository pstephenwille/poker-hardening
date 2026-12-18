import type pg from "pg";
import { describe, expect, test } from "vitest";
import { emptyTestDatabase } from "./test-database.ts";

async function tableNames(database: pg.Pool) {
  const { rows } = await database.query<{ table_name: string }>(
    "select table_name from information_schema.tables where table_schema = 'public'",
  );
  return rows.map((row) => row.table_name);
}

describe("Databases for tests", () => {
  test("are separate, so a table made in one is not in another", async () => {
    const first = await emptyTestDatabase();
    const second = await emptyTestDatabase();

    await first.query("create table notes (text text)");

    expect(await tableNames(first)).toEqual(["notes"]);
    expect(await tableNames(second)).toEqual([]);
  });
});
