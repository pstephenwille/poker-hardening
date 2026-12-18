# Tasks

Each task is one GitHub issue and one pull request. Work test-first, and make every task pass `pnpm check`, `pnpm typecheck` and `pnpm test`.

## 1. CodeQL in CI

- [x] 1.1 Add `pnpm analyze-with-codeql <directory> <folder>`, which runs CodeQL and prints where its report is; verify with a test of its usage message and by running it on the practice app
- [ ] 1.2 Add a reusable workflow that runs it on the calling repo, adds the analyzed commit to the report, uploads the report to code scanning and keeps it as an artifact; verify that the workflow file is valid

## 2. Comparing with a report from CI

- [ ] 2.1 Read a downloaded report for a scanned directory: refuse it unless it's for the directory's commit with nothing changed, and keep only results in that directory, with paths relative to it; verify with tests for each case
- [ ] 2.2 Add `--codeql-report <file>` to `pnpm compare`, and document how to download the report; verify with a test on the practice app

## 3. Backend

- [ ] 3.1 Call the workflow from the backend on pull requests and pushes to `master`; verify that the run uploads the report, and that alerts appear in the Security tab after merging
