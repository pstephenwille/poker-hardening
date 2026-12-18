# Tasks

Each task is one GitHub issue and one pull request. Work test-first, and make every task pass `pnpm check`, `pnpm typecheck` and `pnpm test`.

## 1. Kinds

- [x] 1.1 Carry the sink's kind through the Soufflé rule to each candidate, and clear a candidate only with a sanitizer of its kind; verify with tests of a sink of two kinds and a sanitizer of another kind
- [x] 1.2 Ask Claude about XSS with its own instructions, and keep the open redirect instructions unchanged; verify with a test of an XSS prompt and a test that an open redirect question's fingerprint hasn't changed
- [x] 1.3 Describe each kind as its own SARIF rule; verify with a schema-valid report that has an XSS result linked to CWE-79

## 2. Practice frontend

- [ ] 2.1 Load a codebase whose `tsconfig.json` only references other configs; verify with a test of a Vite-style config
- [ ] 2.2 Add `practice-frontend/` with planted XSS, planted redirects and safe look-alikes, and its right answers by component and kind; verify that it typechecks, and with a test that lists its planted cases

## 3. Browser sources and sinks

- [ ] 3.1 Find sources in the page's URL: `URLSearchParams.get` and `getAll`, `location.search`, `hash` and `href`, and `useParams()`; verify with tests on the practice frontend
- [ ] 3.2 Find HTML sinks of kind `xss`; verify with tests on the practice frontend, including text rendered as a JSX child, which is not a candidate
- [ ] 3.3 Find browser navigation as sinks of both kinds, and not JSX `href`; verify with tests on the practice frontend
- [ ] 3.4 Follow values from JSX attributes into component props; verify with tests of destructured props and a props object
- [ ] 3.5 Check both practice apps in `pnpm verify:planted`; verify by running it with Claude

## 4. The real frontend

- [ ] 4.1 Run CodeQL's client-side XSS and redirect queries in the comparison, and match by kind; verify with a test on the practice frontend
- [ ] 4.2 Scan and compare the real frontend, and record the results and why they differ in `README.md`; verify by running both for real
