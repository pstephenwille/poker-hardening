# poker-hardening

Finds security weaknesses in the poker-timer apps and, over time, fixes them. It follows CodeQL's design: extract facts about the code, query them for risky paths, then ask Claude whether each path is a real vulnerability. [ADR 0001](docs/adr/0001-codeql-style-fact-database.md) explains why, and [GLOSSARY.md](GLOSSARY.md) defines the terms.

## Development

Needs Node 24 and pnpm.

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
