import { describe, expect, test } from "vitest";
import { emptyTestDatabaseUrl } from "../testing/test-database.ts";
import {
  COMPOSE_DATABASE_URL,
  databaseUrl,
  openDatabase,
} from "./open-database.ts";

const NOTHING_LISTENS = "postgres://scanner:secret@127.0.0.1:1/scans";

describe("Choosing the database", () => {
  test("uses POKER_HARDENING_DATABASE_URL when it is set", () => {
    const environment = { POKER_HARDENING_DATABASE_URL: NOTHING_LISTENS };

    expect(databaseUrl(environment)).toBe(NOTHING_LISTENS);
  });

  test("uses the Compose database otherwise", () => {
    expect(databaseUrl({})).toBe(COMPOSE_DATABASE_URL);
  });
});

describe("Opening the database", () => {
  describe("when it is running", () => {
    test("applies the migrations it doesn't have yet", async () => {
      const database = await openDatabase(await emptyTestDatabaseUrl());

      try {
        const { rows } = await database.query(
          "select name from schema_migrations",
        );
        expect(rows).toEqual([{ name: "0001-verdicts-and-scans.sql" }]);
      } finally {
        await database.end();
      }
    });
  });

  describe("when nothing listens at its address", () => {
    test("says where it looked and how to start it, without the password", async () => {
      await expect(openDatabase(NOTHING_LISTENS)).rejects.toThrow(
        new Error(
          "Cannot reach the database at 127.0.0.1:1/scans (connect ECONNREFUSED 127.0.0.1:1). Start it with: docker compose up -d",
        ),
      );
    });
  });
});
