# Design

## Context

The CodeQL bundle for JavaScript (2.27.6, 24 November 2026) was tried by hand on both apps:

| Run | Practice app | Backend |
|---|---|---|
| CodeQL's security queries as shipped | 0 results | 0 results |
| With a Hono model pack | 0 results | 0 results |
| With the model pack and a custom query | 2 results: `/continue`, `/welcome` | 0 results |

The model pack alone isn't enough. CodeQL's open-redirect query takes its input only from frameworks modeled in CodeQL's own code, such as Express, and ignores input declared in a model pack. The custom query reuses that query's data flow, sanitizers and sinks, and adds one thing: input declared in a model pack also counts.

On the backend, CodeQL sees the input (`auth-routes.ts:75`) and both redirects (`:57`, `:108`), but no path between them, because the value goes through the sign-in cookie. On the practice app, it misses `/invite` (a check that a dot segment gets past) and `/resume` (a cookie).

## Goals / Non-Goals

**Goals:**

- The comparison is fair: CodeQL gets the same code, and as much help understanding Hono as a CodeQL user would give it.
- Each difference can be traced to a reason.

**Non-Goals:**

- Making CodeQL find everything. Its gaps are the result.
- Comparing other kinds of vulnerability.

## Decisions

### Install the JavaScript bundle into the home folder

`scripts/install-codeql.sh` downloads `codeql-bundle-javascript-linux64.tar.zst` for 2.27.6 from `github/codeql-action`, checks its SHA-256 and unpacks it to `~/.local/share/codeql-2.27.6`, with a link at `~/.local/bin/codeql`. The JavaScript bundle is a quarter the size of the full one, and has the CLI and the JavaScript queries. Version 2.27.7 is four days old; the newest release at least two weeks old was chosen, as for npm packages.

### The Hono model is a model pack

`codeql/hono-models/` holds `qlpack.yml` and `models/hono.model.yml`. It defines two types:

- `hono.Hono`: what `new Hono()` returns, and what its route methods return, so that chained routes work.
- `hono.Context`: the first parameter of each route's handlers.

From those, the input is `c.req.query()` and `c.req.queries()`, with source kind `remote`. The sink is the first argument of `c.redirect()`, with sink kind `url-redirection`. This matches the scanner's sources and sinks exactly, so the two analyzers are asked the same question.

### One custom query, built on CodeQL's own

`codeql/queries/HonoOpenRedirect.ql` imports CodeQL's `ServerSideUrlRedirectQuery`. It adds one class, which makes a `remote` source from a model pack a source for that query too. Everything else, including what CodeQL counts as a sanitizer, is CodeQL's.

### Match by the redirect's file and line

CodeQL's result points at the redirect's destination, as ours does. Rows are matched on file and start line. Two redirects on one line would merge; neither app has that.

### Keep CodeQL's work in the scan's folder

`pnpm compare` creates the CodeQL database under `<scan folder>/codeql-database`, writes `codeql.sarif` and `comparison.json` there, and prints the comparison. The database is about 10 MB per scan; `runs/` is already ignored by git.

### CI installs CodeQL

The check workflow installs the bundle, cached by version, so a test can run CodeQL on the practice app and check that it reports exactly `/continue` and `/welcome`. That test fails if a CodeQL upgrade changes what it finds, which is something to notice.

## Risks / Trade-offs

- **The model pack could be wrong, and make CodeQL look worse than it is** → the comparison prints CodeQL's sources and sinks count, and the practice app test pins what it finds.
- **CodeQL's license** → free for analyzing open-source code. Both targets are public repositories.
- **About 30 seconds more per comparison** → only `pnpm compare` runs CodeQL. `pnpm scan` doesn't.
