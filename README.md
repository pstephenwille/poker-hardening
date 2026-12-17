# poker-hardening

Finds security weaknesses in the poker-timer apps and, over time, fixes them. It follows CodeQL's design: extract facts about the code, query them for risky paths, then ask Claude whether each path is a real vulnerability. [ADR 0001](docs/adr/0001-codeql-style-fact-database.md) explains why, and [GLOSSARY.md](GLOSSARY.md) defines the terms.

## Scanning

Needs [Claude Code](https://claude.com/claude-code), installed and signed in. Each candidate is sent to Claude to be judged, which counts toward your plan. The scanned app's dependencies must be installed.

```sh
pnpm scan ../backend-poker-timer/packages/api
```

This prints how many candidates ended up in each group:

- **Findings:** Claude judged them to be vulnerabilities.
- **Cleared:** Claude judged them to be harmless.
- **Unjudged:** there is no verdict. Check these yourself, because they may not be safe.

**"Findings: 0" doesn't mean that an app is safe.** The scanner only looks for open redirects that start from the query string.

Each scan keeps its evidence in its own folder under `runs/`:

| File                                                | What it holds                                                                                            |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `facts/node.facts`                                  | Every place in the code that a value passes through: its name, file, start and end                       |
| `facts/flow.facts`                                  | Every step a value takes from one place to another                                                       |
| `facts/source.facts`                                | Where a visitor's input enters                                                                           |
| `facts/sink.facts`                                  | Where a redirect gets its destination                                                                    |
| `facts/cookieWrite.facts`, `facts/cookieRead.facts` | Each cookie's name, and where it is written and read. `*` means the name is only known when the app runs |
| `query/candidate.csv`                               | Each path's start and end                                                                                |
| `query/candidateStep.csv`                           | The steps along each path                                                                                |
| `report.sarif`                                      | The results, with Claude's reasoning and the path for each one                                           |

The `.facts` and `.csv` files are tab-separated text. A place such as `src/app.ts:12:18-12:37` means line 12, columns 18 to 37. SARIF is a standard format for analyzer results that many editors and security tools can open.

To check the scanner itself, with real Claude, against the practice app's known answers:

```sh
pnpm verify:planted
```

It takes about 30 seconds, and fails if any answer is wrong.

## Development

Needs Node 24, pnpm and [Soufflé](https://souffle-lang.github.io) 2.5, the program that runs the rules. On Ubuntu:

```sh
scripts/install-souffle.sh
```

It downloads Soufflé's package for Ubuntu 24.04, checks it against a pinned checksum and installs it with `apt`, which asks for your password. There is no package for Ubuntu 26.04, but this one works there.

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

Don't hint at the answer in the app's code, including in names and comments. Claude reads that code, so a function called `unsafeRedirect` would test nothing. A test rejects the most obvious hints.
