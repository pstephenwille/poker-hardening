# Proposal

## Why

The scanner's results have only been checked against the practice app's known answers, which we wrote ourselves. CodeQL is the established analyzer this pipeline imitates. Running it on the same code shows what each one finds that the other misses, and why.

A first try showed the main gap. Out of the box, CodeQL reports nothing on either app, because it has no model of Hono: it never sees the query string as input or `c.redirect` as a redirect.

## What Changes

- Install a pinned CodeQL, checked against its checksum, like Soufflé.
- Teach CodeQL about Hono the standard way: a model pack, written in YAML, that names Hono's input and redirects. Add a small query that reuses CodeQL's own open-redirect logic and accepts that input.
- Add `pnpm compare <directory>`. It scans as usual, runs CodeQL on the same code, and lists each redirect with what each analyzer said about it.
- Record what the comparison shows for the practice app and the backend.

Not in this change: other kinds of vulnerability (slice 5), and storing CodeQL's results in the database.

## Capabilities

### New Capabilities

- `reference-comparison`: running the reference analyzer on the same code and comparing its results with the scanner's.

### Modified Capabilities

None.

## Impact

- **New tool:** the CodeQL CLI, about 140 MB, in `~/.local/share`. CodeQL is free to use on open-source code, and both targets are public.
- **CI:** installs CodeQL too, so that a test can check the Hono model against the practice app.
- **Scanned apps:** not changed.
