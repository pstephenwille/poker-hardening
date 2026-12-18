# Design

## Context

A scan today writes its evidence to `runs/<time>/` and forgets it. Judging is the only slow and costly step: about 2.5 seconds and 1.4 cents of plan usage per candidate. The SARIF fingerprint already recognizes the same candidate across scans, but nothing remembers what the last scan said about it.

## Goals / Non-Goals

**Goals:**

- A verdict is reused only when Claude would be asked exactly what it was asked before.
- State lives where slice 7 (embeddings) and slice 9 (Neon) need it, so neither has to move it.
- Every part stays visible: the tables can be read with `psql`, and the migrations are plain SQL.

**Non-Goals:**

- Sharing state between machines. That is slice 9.
- A command for browsing history. The tables and the scan's output are enough for now.

## Decisions

### Postgres 18 with pgvector, in Docker Compose

`compose.yaml` runs `pgvector/pgvector:1.0.0-pg18` on port 5433, so it doesn't clash with another Postgres on 5432, with its data in a named volume. Postgres 18 is what Neon offers, so slice 9 can move the same schema. The `vector` extension is installed in the image but not created until slice 7 needs it.

The scanner reads `POKER_HARDENING_DATABASE_URL`, which defaults to the Compose database. If it can't connect, it stops before extracting anything and says to run `docker compose up -d`.

### `pg`, with plain SQL

`pg` (node-postgres) is the standard driver. Queries are written as SQL with parameters, without a query builder or ORM, so what is stored is easy to see.

### Numbered SQL migrations, applied on start

`migrations/0001-verdicts-and-scans.sql` and later files are applied in name order, each in its own transaction, and recorded in `schema_migrations`. A scan applies any that are pending before it starts. Tools such as dbmate and node-pg-migrate work the same way; the runner here is a few lines, so the mechanism stays visible, and the files would work with either tool if we switch.

### Tests use a real Postgres from Testcontainers

Vitest's global setup starts one `pgvector/pgvector:1.0.0-pg18` container for the whole test run, with Testcontainers, and migrates a template database. Each test that needs Postgres gets its own database copied from that template, so tests stay independent. The same works in GitHub Actions, whose runners have Docker. An in-memory stand-in was rejected: the point of the slice is learning how the real database behaves.

### A verdict is keyed by the question, not by the SARIF fingerprint

The key is a SHA-256 of the judge model, its effort, the instructions, the question and the answer's JSON Schema: everything Claude Code is given. The SARIF fingerprint leaves line numbers out, so that a moved candidate is still recognized. The question includes line numbers, and Claude's reasoning cites them. Keying on the question means a moved line costs one more judgment, but a reused verdict always matches what it describes. A change to the prompt or the model can't reuse an old verdict by mistake.

### Store the answer, not the judgment

The stored value is Claude's answer as it arrived: reasoning, severity and suggested sanitizer. A reused answer goes through the same checks as a new one, so if the checks change, old answers follow them. Only an answer that passed the checks, from the judge model alone, is stored. Declined, cut-off and malformed answers are not, so those candidates are asked again next time.

### Tables

| Table | One row per | Holds |
|---|---|---|
| `verdicts` | question | question fingerprint, judge model, answer (`jsonb`), when it was given |
| `scans` | completed scan | codebase, commit, uncommitted changes, judge model, start time, report path |
| `scan_results` | result in a scan's report | scan, SARIF fingerprint, outcome, severity, file and line of the redirect, whether reused |

A scan and its results are written in one transaction after the report, so a scan that fails leaves nothing behind. The codebase is the `name` in its `package.json`, or its absolute path when it has none.

### Comparing with the previous scan

Findings are matched by SARIF fingerprint against the latest earlier scan of the same codebase. A finding whose code changed shows up as one gone and one new. That is accurate: it is no longer the same candidate.

## Risks / Trade-offs

- **The scanner now needs Docker running** → it says so and how to start it. Tests start their own container.
- **Claude's answers vary between runs, and reuse hides that** → an unchanged question always gets the first answer. Slice 6, which compares models, can clear or bypass the stored verdicts on purpose.
- **A wrong verdict stays wrong until the code changes** → `delete from verdicts where ...` removes it; the README shows how.
