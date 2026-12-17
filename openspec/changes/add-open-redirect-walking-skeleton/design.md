# Design

## Context

The repo holds only `GLOSSARY.md`, an ADR and OpenSpec files. ADR 0001 explains why the pipeline extracts facts and queries them with Datalog. Terms in this document are defined in the glossary.

A short trial on 2026-12-17 checked the parts that carried the most risk:

- **Soufflé 2.5** (the Ubuntu 24.04 build) runs on this Ubuntu 26.04 machine. A rule like the one below reported an unprotected path and left out one that passed through a sanitizer.
- **ts-morph 28** loaded the real backend (97 files) and recognized all three `c.redirect` calls in `auth-routes.ts` as Hono's. It uses its own copy of TypeScript (6.0.2), so the target's TypeScript 7 doesn't get in the way.

## Goals / Non-Goals

**Goals:**

- Every stage writes something a person can open and understand.
- Each stage can be tested without the others, and only one check needs Claude.

**Non-Goals:**

- The recognized sanitizer list and flow rules for cookies (slice 2).
- Postgres, the verdict cache and run history (slice 3).
- Sources other than the query string, and frameworks other than Hono.
- Scanning in GitHub Actions. Scans are run by hand until slice C; only this repo's own tests run there.

## Decisions

### Four stages with files or plain data between them

`src/extract` → `src/query` → `src/judge` → `src/report`, joined by `src/cli.ts`. Each scan writes to `runs/<timestamp>/`, which git ignores:

| File | Written by |
|---|---|
| `facts/*.facts` | extract |
| `query/*.csv` | Soufflé |
| `report.sarif` | report |

### Facts describe value flow between places in the code

A place is an expression or a declared name, identified by its file and its start and end positions. The start alone isn't enough: in `c.req.query("next") ?? HOME`, three expressions start at the same character. Four relations are enough for this slice, as tab-separated files:

| Relation | Columns |
|---|---|
| `node` | place, file, start line, start column, end line, end column |
| `flow` | from, to |
| `source` | place |
| `sink` | place, kind |

The extractor writes a `flow` fact when a value moves:

- from an initial or assigned value to the variable, including destructuring and loops, and from the variable to its uses;
- from an argument to the parameter, and from a returned expression to the call, for functions in the codebase;
- from an argument to the result, for functions outside it, because their code isn't analyzed;
- through `??`, `||`, `? :`, `+`, template strings, `await`, property access, object and array literals, type assertions and parentheses.

Three ways for values to move are not recorded yet: through an object's property when it is set by assignment (`box.value = input`), through a callback given to outside code (`items.map((item) => ...)`), and through anything outside the program, such as a cookie.

It ignores conditions such as `if (!path.startsWith("/"))`, so a checked value still flows. That is what keeps possible sanitizers on the path for Claude to judge.

Sources and sinks are recognized by the **declaration** they resolve to (`query` and `redirect` in Hono's types), not by name.

### The open redirect rule is one Soufflé file

```prolog
reaches(source, source) :- source(source).
reaches(source, next) :- reaches(source, place), flow(place, next).
candidate(source, sink) :- reaches(source, sink), sink(sink, "open-redirect").
```

This is the idea; the real file also declares types. A second output, `candidateStep(source, sink, from, to)`, lists the flow steps that lie on each candidate's path, and TypeScript picks the shortest route through them to show. Keeping path-finding inside the rule means that slice 2's sanitizers will apply to the path as well as to the candidate.

### Claude returns a structured verdict

- The scanner runs Claude Code for each candidate, which uses the sign-in already on the machine. No API key is needed.
- Claude Code is started with the scanner's own instructions and no tools, personal settings or connected services, so the judge sees only what it is given.
- The answer has a fixed shape: reasoning, then a severity. A severity of `none` means the candidate is cleared, so an answer can't contradict itself.
- The model is `claude-opus-5-5` with effort set to `high`, because a wrong "not vulnerable" costs more than extra thinking.
- Claude gets the ordered path, the full text of every function on it, and the functions and constants that they use.
- A declined, cut-off or malformed answer makes the candidate unjudged. So does an answer in which another model took part, because slice 6 compares models by their verdicts.
- Candidates are judged one at a time, because each one starts its own Claude Code.
- Tests use stand-ins for Claude Code, so they need no sign-in.

Calling the Claude API directly was built first. It gives finer control, but it needs a separate account and key. Slice 9 will need a credential in GitHub Actions, either an API key or a token from `claude setup-token`.

### SARIF expresses all three outcomes

| Outcome | `kind` | `level` |
|---|---|---|
| Finding | `fail` | `error` for critical and high, `warning` for medium, `note` for low |
| Cleared | `pass` | `none` |
| Unjudged | `open` | `none` |

The path goes in `codeFlows`. The fingerprint in `partialFingerprints` is a hash of the kind of vulnerability, each step's file and code text, and the text of each function on the path. If two candidates in one scan have the same hash, they are numbered in file order.

### The practice app doesn't give away its answers

`practice-app/` is a small Hono app in the same pnpm workspace, on the backend's Hono version. The right answers live in `practice-app/planted.json`, which the scanner doesn't read. Code in the app must not use names or comments such as "vulnerable", "safe" or "unsafe", because Claude reads that code and would be told the answer.

| Case | Right answer |
|---|---|
| Redirects straight to a query string value | finding |
| Passes it through a check that only tests for a leading `/`, which lets `//evil.example` through | finding |
| Passes it through a check that resolves the path first, which lets `/..//evil.example` through | finding |
| Passes it through an adequate check in another file | candidate, cleared |
| Redirects to a fixed address | no candidate |
| Passes it to its own `redirect` method that isn't Hono's | no candidate |

Each later slice that adds a kind of vulnerability adds its cases here.

### Two ways to check the practice app

- `pnpm test` runs real extraction and real Soufflé with a stand-in judge, and checks that the candidates match `planted.json`.
- `pnpm verify:planted` also uses real Claude and compares the verdicts. It is run by hand, because it uses the owner's Claude plan and its result can vary.

### Nothing merges without a ticket

Two checks are required on every pull request: `ticket`, which asks GitHub whether the pull request will close an issue, and `check`, which runs the linter, the type checker and the tests. The ruleset has no bypass, so it applies to admins too.

## Risks / Trade-offs

- [The flow rules miss a way that values move, so a vulnerability is silently missed] → Every rule has a test. Slice 4's comparison with CodeQL is there to find the gaps.
- [Treating every outside function as passing its input through creates extra candidates] → Claude clears them, and slice 2 adds the recognized sanitizer list.
- [A function called from two places joins their values, so one caller's input can appear to reach the other's result] → Claude can clear the extra candidates. CodeQL avoids them by tracking which call a value came through, which could become a later improvement.
- [Soufflé has no package for Ubuntu 26.04] → Use the 24.04 package. The program itself was tried here, but installing the package with `apt` was not. The scan checks for Soufflé first and explains how to install it.
- [ts-morph's TypeScript is older than the target's] → The scan stops if the code can't be resolved, instead of continuing with gaps.
- [Claude's verdicts can vary between runs] → The automated tests don't depend on them, and the report records the model and reasoning.
