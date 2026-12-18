# Proposal

## Why

Every scan asks Claude about every candidate again, even when nothing on its path has changed. That costs plan usage and time, and gives Claude another chance to answer differently for no reason. The scanner also forgets each scan once it has printed it, so there is no way to tell whether a finding is new or what a fix removed.

## What Changes

- Keep state in Postgres with pgvector, run locally in Docker. The scanner refuses to start without it, with instructions to start it.
- Store each complete verdict under a fingerprint of exactly what Claude was asked. When a later scan would ask the same question of the same model, reuse the verdict instead.
- Never store an unjudged candidate, so it is asked again next time.
- Record every scan: the codebase, its commit, the judge model and each result.
- Say in the scan's output how many verdicts were reused, and which findings are new or gone since the previous scan of the same codebase.

Not in this change: embeddings (slice 7, which is why the database has pgvector), and moving the database to Neon (slice 9).

## Capabilities

### New Capabilities

- `scan-history`: what is recorded about each scan, and how a scan is compared with the one before.

### Modified Capabilities

- `candidate-judgment`: reuses a verdict when the same question was asked before.

## Impact

- **New requirement:** Docker, to run Postgres. Tests start their own Postgres with Testcontainers, in CI too.
- **New dependencies:** `pg`, and `@testcontainers/postgresql` for tests.
- **Scanned apps:** not changed.
