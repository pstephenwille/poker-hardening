# Tasks

Each task is one GitHub issue and one pull request. Work test-first, and make every task pass `pnpm check`, `pnpm typecheck` and `pnpm test`.

## 1. CodeQL

- [x] 1.1 Install CodeQL 2.27.6 with a pinned checksum, locally and in CI, and document it; verify that `codeql version` works after the script, in CI too
- [ ] 1.2 Add the Hono model pack and the custom open-redirect query; verify with a test that CodeQL reports exactly `/continue` and `/welcome` in the practice app
- [ ] 1.3 Run CodeQL on a directory and keep its report in a given folder, and say how to install it when it's missing; verify with tests for the practice app and a missing program

## 2. Comparison

- [ ] 2.1 Match the scanner's results with CodeQL's by the redirect's file and line; verify with tests for a redirect both report, one only the scanner reports, one only CodeQL reports and one that only CodeQL reports while the scanner cleared it
- [ ] 2.2 Add `pnpm compare <directory>`, which scans, runs CodeQL, prints the comparison and saves it; verify with a test on the practice app and with a missing CodeQL

## 3. Results

- [ ] 3.1 Compare the practice app, the backend before its fix and the backend after it, and record what each analyzer missed and why in `README.md`; verify by running all three for real
