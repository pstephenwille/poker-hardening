# Tasks

Work test-first: write each test, see it fail for the expected reason, then write the code. Every task also passes `pnpm check` and `pnpm typecheck`.

Each task is one GitHub issue and one pull request, and the pull request ticks off its task here.

## 1. Project setup

- [x] 1.1 Require every pull request to link an issue, with a `ticket` check that fails otherwise and a ruleset that blocks direct pushes to `main`; verify that the check fails on a pull request with no issue and passes once one is linked
- [x] 1.2 Set up the pnpm workspace with Node 24, TypeScript, Biome and Vitest, using `backend-poker-timer`'s settings, ignore `runs/` in git, and add a required `check` job that runs on every pull request with Soufflé installed; verify `pnpm check`, `pnpm typecheck` and `pnpm test` succeed locally and in the job
- [ ] 1.3 Install Soufflé 2.5 from its Ubuntu 24.04 package and write the steps in `README.md`; verify `souffle --version` prints 2.5 (needs the user's password for `sudo`)

## 2. Practice app with planted vulnerabilities

- [x] 2.1 Create `practice-app/` as a Hono app with the two planted vulnerabilities: a redirect straight to a query string value, and one behind a check that only tests for a leading `/`; verify with request tests that each one redirects to `//evil.example`
- [x] 2.2 Add the three safe look-alikes: an adequate check in another file, a fixed address, and a `redirect` method that isn't Hono's; verify with request tests that none of them redirects to another site
- [x] 2.3 Record the right answer for all six cases in `practice-app/planted.json`; verify with a test that every route in the app has an entry and that no source file contains "vulnerable", "safe" or "unsafe"
- [x] 2.4 Document in `README.md` how to add a planted vulnerability, including why its code must not hint at the answer; verify that the steps match how 2.1 to 2.3 were done
- [x] 2.5 Fix `/account`, which let `/..//evil.example` through, and keep its original check on a new route as a third planted vulnerability; verify with request tests that `/account` stays in the app and the new route leaves it

## 3. Extract facts

- [x] 3.1 Load a codebase from its `tsconfig.json`, and stop with a clear error when the configuration is missing or an import can't be resolved; verify with tests for both errors
- [x] 3.2 Record sources and sinks by the Hono declaration they resolve to; verify with tests that the practice app's own `redirect` method is not a sink
- [x] 3.3 Record flow within a function: variables, operators, template strings, `await` and property access; verify with one test for each
- [x] 3.4 Record flow between functions: arguments, return values, functions in other files, and functions outside the codebase; verify with one test for each
- [x] 3.5 Write the facts as tab-separated files in the scan's folder; verify with a test that reads them back

## 4. Query for candidates

- [x] 4.1 Run Soufflé from TypeScript, and stop with installation instructions when it is missing or with its own message when a rule fails; verify with tests for a successful run and both errors
- [x] 4.2 Write the open redirect rule with its candidates and path steps; verify with small hand-written facts that cover a direct path, a path of several steps, a loop and no path
- [x] 4.3 Turn the results into candidates with an ordered path; verify that scanning the practice app gives exactly the four candidates in `planted.json`, and that the cross-file one includes the steps inside the check

## 5. Judge candidates

- [x] 5.1 Build the prompt from the path and the full text of every function on it; verify with a test that the cross-file check's code is included and nothing from `planted.json` is
- [x] 5.2 Get a structured verdict from Claude Opus 5.5; verify with a stand-in client that a valid answer becomes a verdict
- [x] 5.3 Mark declined and cut-off answers as unjudged and carry on with the rest, but stop the scan on credential and service errors; verify with stand-in tests for each

## 6. Report

- [x] 6.1 Write findings, cleared candidates and unjudged candidates as SARIF with their paths; verify against the official SARIF 2.1.0 schema, including a scan with no candidates
- [x] 6.2 Add fingerprints; verify with tests that added blank lines leave one unchanged, that editing a function on the path changes it, and that two identical candidates get different ones

## 7. Run it end to end

- [x] 7.1 Add `pnpm scan <directory>`, which runs every stage, keeps each scan in its own folder and prints the three counts; verify with a test that scans the practice app using a stand-in judge and leaves its files unchanged
- [x] 7.2 Add `pnpm verify:planted`, which scans the practice app with real Claude and compares the verdicts with `planted.json`; verify that all four candidates get the right verdict (needs Claude Code, signed in)
- [x] 7.3 Document both commands in `README.md`, with how to read each file in a scan's folder; verify by following the steps from a fresh clone
- [x] 7.4 Judge through Claude Code instead of the Claude API, so no API key is needed; verify with stand-in programs for a verdict, a refusal, an unusable answer, a missing program and a missing sign-in
