# poker-hardening

Finds security weaknesses in the poker-timer apps and, over time, fixes them. It follows CodeQL's design: extract facts about the code, query them for risky paths, then ask Claude whether each path is a real vulnerability. [ADR 0001](docs/adr/0001-codeql-style-fact-database.md) explains why, and [GLOSSARY.md](GLOSSARY.md) defines the terms.

## Scanning

Needs [Claude Code](https://claude.com/claude-code), installed and signed in, and the database running (see [Development](#development)). Each candidate is sent to Claude to be judged, which counts toward your plan. The scanned app's dependencies must be installed.

```sh
pnpm scan ../backend-poker-timer/packages/api
pnpm scan ../frontend-poker-timer
```

This prints how many candidates ended up in each group:

- **Findings:** Claude judged them to be vulnerabilities.
- **Cleared:** Claude judged them to be harmless.
- **Unjudged:** there is no verdict. Check these yourself, because they may not be safe.

It then says how many verdicts were reused from earlier scans, and which findings are new or gone since the previous scan of the same codebase.

**"Findings: 0" doesn't mean that an app is safe.** The scanner only looks for two kinds of vulnerability: open redirects, and cross-site scripting (XSS) in the browser. It only follows input from the page's URL, not from API responses.

### What a scan remembers

Each verdict is stored in the database under a fingerprint of exactly what Claude was asked: the model, the instructions, the code shown and the path. When a later scan would ask the same question, it reuses the stored verdict instead. That costs nothing, and the report marks the result with `"verdictReused": true`. If any of those things changes, even if the code only moves to other lines, Claude is asked again. An unjudged candidate is never stored, so the next scan asks about it again.

Each scan is recorded as well, with its codebase, commit, judge model and results. That is how the output knows what is new or gone.

To have Claude judge a candidate again, find `questionFingerprint` in its result in `report.sarif`, and remove that verdict:

```sh
docker compose exec database psql -U poker_hardening \
  -c "delete from verdicts where question_fingerprint = '<questionFingerprint>'"
```

`truncate verdicts` removes them all.

### Trusting a sanitizer

When Claude clears a candidate because of one function, the scan suggests trusting that function. Nothing changes until a person approves it:

```sh
pnpm approve-sanitizer ../backend-poker-timer/packages/api src/auth/return-to.ts sanitizeReturnTo
```

This shows the function and everything it uses, and asks you to type `yes`. Read the code as an attacker would: is there any input for which the result isn't safe? The approval is saved in `recognized-sanitizers.json`, which you commit through a pull request. From then on, redirects that use the function's result aren't reported or sent to Claude.

If the function or anything it uses changes, the approval stops applying and the scan says so. Approve it again after reading the new code.

### Scanning an older version

This scans the backend from just before its sign-in redirect was fixed, without touching your working copy:

```sh
git -C ../backend-poker-timer worktree add --detach /tmp/backend-before-fix e805b82
(cd /tmp/backend-before-fix && pnpm install --frozen-lockfile)
pnpm scan /tmp/backend-before-fix/packages/api
git -C ../backend-poker-timer worktree remove --force /tmp/backend-before-fix
```

It gives one finding: `/..//evil.example` got past `sanitizeReturnTo`. Scanning the current version clears the same redirect.

### Files from a scan

Verdicts and the history of scans are in the database. Each scan also keeps its evidence in its own folder under `runs/`:

| File                                                | What it holds                                                                                            |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `facts/node.facts`                                  | Every place in the code that a value passes through: its name, file, start and end                       |
| `facts/flow.facts`                                  | Every step a value takes from one place to another                                                       |
| `facts/source.facts`                                | Where a visitor's input enters                                                                           |
| `facts/sink.facts`                                  | Where a redirect gets its destination                                                                    |
| `facts/cookieWrite.facts`, `facts/cookieRead.facts` | Each cookie's name, and where it is written and read. `*` means the name is only known when the app runs |
| `facts/recognizedSanitizer.facts`                   | Each result of an approved sanitizer, where a path stops                                                 |
| `query/candidate.csv`                               | Each path's start and end                                                                                |
| `query/candidateStep.csv`                           | The steps along each path                                                                                |
| `report.sarif`                                      | The results, with Claude's reasoning, the path and the fingerprint of the question for each one          |

The `.facts` and `.csv` files are tab-separated text. A place such as `src/app.ts:12:18-12:37` means line 12, columns 18 to 37. SARIF is a standard format for analyzer results that many editors and security tools can open.

To check the scanner itself, with real Claude, against the known answers of the practice app and the practice frontend:

```sh
pnpm verify:planted
```

It prints a table for each app, and fails if any answer is wrong. A first run takes about two minutes. Later runs reuse the stored verdicts and take a few seconds, until a practice app or the prompt changes.

## Comparing with CodeQL

[CodeQL](https://codeql.github.com) is the established analyzer that this one imitates. To run both on the same code and see where they differ:

```sh
pnpm compare ../backend-poker-timer/packages/api
```

It scans as usual, then runs CodeQL on the same directory and prints a row for every sink either one reported, once for each kind: `open-redirect` or `xss`. CodeQL's report and the comparison are saved next to the scanner's report, as `codeql.sarif` and `comparison.json`. CodeQL adds about 15 seconds, or 45 the first time, while it compiles its query.

CodeQL runs three queries: its own `js/xss` and `js/client-side-unvalidated-url-redirection`, which already know React and the DOM, and `codeql/queries/HonoOpenRedirect.ql` for the server. Out of the box, CodeQL reports nothing in the backend and misses most of the practice frontend, because it has no model of Hono or React Router. `codeql/` teaches it:

- `codeql/framework-models/` is a model pack: data that tells CodeQL that `c.req.query()` and React Router's `useSearchParams()` and `useParams()` give a visitor's input, and that the first argument of `c.redirect()` is where the browser is sent. These are the scanner's own sources and sinks.
- `codeql/queries/HonoOpenRedirect.ql` is CodeQL's own server-side open-redirect query, with one addition: input declared in a model pack counts. As shipped, the query only takes input from frameworks built into CodeQL, such as Express.

CodeQL's client-side redirect query also reports Hono's redirects, because both queries read the same sink from the model pack. Both are open redirects at the same line, so the comparison lists them once.

### CodeQL in CI

The backend also runs CodeQL in CI, on every pull request and every push to `master`. Its workflow calls [`.github/workflows/codeql-reference.yml`](.github/workflows/codeql-reference.yml) in this repo. That workflow runs `pnpm analyze-with-codeql` on the whole backend repo with the Hono model, records the analyzed commit in the report, and uploads it to the backend's Security tab, under **Code scanning**. The backend calls it at `main`, so a change here changes what the backend's next run does.

To compare the scanner with a report from CI instead of running CodeQL locally, check out the commit that CI analyzed, download the report and pass it to `pnpm compare`:

```sh
git -C ../backend-poker-timer switch master
git -C ../backend-poker-timer pull
gh run list -R pstephenwille/backend-poker-timer -w "CodeQL reference" -b master -L 1
gh run download <run id> -R pstephenwille/backend-poker-timer -n codeql-report -D runs/from-ci
pnpm compare ../backend-poker-timer/packages/api --codeql-report runs/from-ci/codeql-report.sarif
```

The comparison stops before scanning if the report is for a different commit, or if the scanned directory has uncommitted changes, because line numbers wouldn't match. Use runs from pushes to `master`: a pull request's run analyzes GitHub's merge of the pull request, a commit that isn't checked out on your machine.

CI analyzes the whole repo, so the report's paths start at its root, like `packages/api/src/app.ts`. The comparison keeps only redirects inside the scanned directory.

### What the comparison showed

With CodeQL 2.27.6 on 18 December 2026:

| Code                               | Redirect             | Scanner | CodeQL       | Why they differ                                                                                               |
| ---------------------------------- | -------------------- | ------- | ------------ | ------------------------------------------------------------------------------------------------------------- |
| Practice app                       | `/continue`          | finding | reported     |                                                                                                               |
|                                    | `/welcome`           | finding | reported     |                                                                                                               |
|                                    | `/invite`            | finding | not reported | CodeQL doesn't follow a value through `new URL()` or `URL.parse()`                                            |
|                                    | `/account`           | cleared | not reported | They agree, but CodeQL loses the value at `URL.parse()`, as for `/invite`. It never checks `sameAppPath`      |
|                                    | `/resume`            | finding | not reported | The value goes through a cookie, and CodeQL doesn't connect a cookie's write to its read                      |
| Backend before its fix (`e805b82`) | `auth-routes.ts:108` | finding | not reported | Both reasons: `sanitizeReturnTo` parses the value with `URL.parse()`, then it goes through the sign-in cookie |
|                                    | `auth-routes.ts:57`  | cleared | not reported |                                                                                                               |
| Backend after its fix (`2d95a54`)  | both redirects       | cleared | not reported | They agree, for the same two reasons                                                                          |

CodeQL found nothing that the scanner missed. Where both say a redirect is safe, CodeQL says so only because it lost track of the value, not because it checked the code that protects it. The open redirect fixed in the backend's PR #47 was found only by the scanner.

The URL parsing gap was checked with four variants of a redirect through `new URL()` and `URL.parse()`, reading `pathname`, `href` or both `pathname` and `search`. CodeQL reported none of them, and did report the same input passed through a template string.

### What the frontend comparison showed

With CodeQL 2.27.6, its own client-side queries and the React Router model, on 18 December 2026:

| Code                      | Sink                                              | Kind          | Scanner      | CodeQL       | Why they differ                                                                                                 |
| ------------------------- | ------------------------------------------------- | ------------- | ------------ | ------------ | --------------------------------------------------------------------------------------------------------------- |
| Practice frontend         | `ProfileBio`, through `Banner`                    | xss           | finding      | reported     |                                                                                                                 |
|                           | `PhotoCaption`                                    | xss           | finding      | reported     |                                                                                                                 |
|                           | `SectionTitle`                                    | xss           | finding      | reported     |                                                                                                                 |
|                           | `ContinueButton`                                  | both          | finding      | reported     |                                                                                                                 |
|                           | `ReturnButton`                                    | open-redirect | finding      | reported     |                                                                                                                 |
|                           | `ReturnButton`                                    | xss           | cleared      | reported     | Only `http`, `https` or a slash gets through. CodeQL doesn't treat the regular expression check as a sanitizer  |
|                           | `ExternalLink`'s `href`                           | both          | no candidate | reported     | React 19 blocks `javascript:` in `href`, and a link needs a click. CodeQL treats `href` as a sink of both kinds |
|                           | `ResumeReading`                                   | open-redirect | finding      | not reported | CodeQL loses the value at `new URL()`, as in the backend                                                        |
|                           | `EscapedNote`, `StayInApp`, `ResumeReading`'s XSS |               | cleared      | not reported | They agree                                                                                                      |
| Real frontend (`16cb296`) | `leaveApp`'s `location.assign`                    | both          | no candidate | not reported | They agree. The scanner had four false alarms until its calls became context-sensitive                          |

Without the React Router model, CodeQL reported only `PhotoCaption` and `SectionTitle`, the two cases that read `location` directly. Like Hono, React Router needs a model before CodeQL sees its input.

In the real frontend, the first scan had four candidates, and all four were false alarms that Claude cleared. A route parameter and the `?playedOn=` value go into tournament requests. Their responses go through the shared helper `parseLeniently`, and so does the sign-out response, whose `signOutUrl` is where `leaveApp` sends the browser. The scanner followed a value into a function and out to every caller of that function, so it joined the two flows. Claude found the same thing from the code: "the analyzer joined two separate calls to the shared helper parseLeniently". CodeQL matches each call with its own return, which is called context sensitivity, so it never reported them.

The scanner is now context-sensitive too. The rule summarizes what each function's parameters reach, and returns a value only to the call that passed it in. The real frontend has no candidates now, and the practice frontend's `SearchSummary` and `SignOutButton` share a helper the same way, so this stays checked.

A planted case taught something too. The code that is now `ResumeReading` was first planted as the safe `StayInApp`, and Claude called it a finding. Claude was right: `/.//evil.example` passes the origin check, then leaves the app as `//evil.example`. That's the same dot-segment trick as the backend's sign-in bug.

## Development

Needs Node 24, pnpm and [Soufflé](https://souffle-lang.github.io) 2.5, the program that runs the rules. On Ubuntu:

```sh
scripts/install-souffle.sh
```

It downloads Soufflé's package for Ubuntu 24.04, checks it against a pinned checksum and installs it with `apt`, which asks for your password. There is no package for Ubuntu 26.04, but this one works there.

[CodeQL](https://codeql.github.com) 2.27.6 is the reference analyzer that the scanner is compared with:

```sh
scripts/install-codeql.sh
```

It downloads CodeQL's JavaScript bundle, about 140 MB, checks it against a pinned checksum and unpacks it into `~/.local/share`, with `codeql` linked in `~/.local/bin`. It needs no password. CodeQL is free to use on open-source code, and both poker-timer apps are public.

Scans keep verdicts and their history in Postgres, with the pgvector extension for later. It runs in Docker:

```sh
docker compose up -d      # start it; data survives restarts
docker compose exec database psql -U poker_hardening   # look inside
docker compose down       # stop it
```

It listens on port 5433, and only on this machine.

The tests don't use it. They start their own Postgres with [Testcontainers](https://testcontainers.com), so Docker must be running.

```sh
pnpm install
pnpm check      # linter and formatter
pnpm typecheck
pnpm test
```

Every pull request must link an issue, for example with `Closes #12` in its description. Nothing merges without one.

## Planting a vulnerability

`practice-app/` is a small app with vulnerabilities planted in it, so the scanner can be checked against known answers. Never deploy it. To add a case:

1. In `practice-app/src/app.test.ts`, write a request test that performs the attack, and see it fail.
2. Add a route to `practice-app/src/app.ts` that lets the attack through, and see the test pass.
3. Add the route to `practice-app/planted.json` with its right answer and the reason. The answer is `finding`, `cleared` (it should be reported, then cleared by Claude) or `no candidate` (it should never be reported).
4. Add a safe route that looks similar, with tests that the attack fails there.

`practice-frontend/` does the same for the browser: a React 19 app with planted XSS and client-side redirects. Its cases in `practice-frontend/planted.json` are named by the component that reads the visitor's input, with a right answer for each kind. Unlike the practice app, it has no tests that perform the attacks yet.

Don't hint at the answer in the app's code, including in names and comments. Claude reads that code, so a function called `unsafeRedirect` would test nothing. A test rejects the most obvious hints.
