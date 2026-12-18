# Tasks

Each task is one GitHub issue and one pull request. Work test-first, and make every task pass `pnpm check`, `pnpm typecheck` and `pnpm test`.

## 1. Database

- [x] 1.1 Run Postgres 18 with pgvector in Docker Compose on port 5433, and document how to start it; verify that `docker compose up -d` gives a database where `create extension vector` works
- [x] 1.2 Give each test its own Postgres database, copied from a template in one Testcontainers container; verify with a test that two tests don't see each other's tables, locally and in CI
- [x] 1.3 Apply numbered SQL migrations in order, each once and in its own transaction, and add the first one with `verdicts`, `scans` and `scan_results`; verify with tests for a new database, a database that is up to date, a new migration and a migration that fails
- [x] 1.4 Connect to `POKER_HARDENING_DATABASE_URL`, defaulting to the Compose database, and stop with how to start it when it can't be reached; verify with a test against a port where nothing listens

## 2. Reuse verdicts

- [x] 2.1 Fingerprint the question asked of Claude; verify with tests that the same evidence gives the same fingerprint, and that changed code, a moved line, another model and other instructions each give a different one
- [x] 2.2 Store answers that passed the checks under their question's fingerprint, and connect `pnpm scan` to the database; verify with tests that declined, cut-off and malformed answers are not stored, and that the scan command stops when the database isn't running
- [x] 2.3 Reuse a stored verdict instead of asking Claude, turning the stored answer into a judgment with the same checks as a new one, mark it as reused in the report and count reuses in the output; verify with tests for an unchanged candidate, a changed one and one that was unjudged

## 3. Scan history

- [x] 3.1 Record each completed scan and its results, with the commit and whether there were uncommitted changes; verify with tests for a git working copy, a folder outside git and a scan that fails
- [x] 3.2 Print which findings are new and which are gone since the previous scan of the same codebase; verify with tests for a first scan, a fixed finding, a new finding and another codebase's scan in between

## 4. Real use

- [ ] 4.1 Connect `pnpm verify:planted` to the database, and document state, reuse and how to remove a verdict in `README.md`; verify by scanning the backend twice, with the second scan asking Claude nothing
