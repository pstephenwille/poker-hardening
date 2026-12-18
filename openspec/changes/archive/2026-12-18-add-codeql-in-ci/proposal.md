# Proposal

## Why

`pnpm compare` runs CodeQL on your own machine, each time it's needed. Large teams run CodeQL in CI on every push instead, and look at its alerts in GitHub's Security tab. Doing that here shows how that setup works. It also means the scanner can be compared with a CodeQL report that CI already made, without running CodeQL locally.

## What Changes

- Add `pnpm analyze-with-codeql <directory> <folder>`, which runs CodeQL the same way `pnpm compare` does, so that CI and local runs use one set of commands.
- Add a reusable workflow in this repo. It runs CodeQL with the Hono model pack on the repo that calls it, records which commit it analyzed, uploads the report to GitHub code scanning, and keeps it as a workflow artifact.
- Add `pnpm compare <directory> --codeql-report <file>`, which compares the scanner with a downloaded report instead of running CodeQL. It refuses a report for a different commit than the scanned one, because line numbers wouldn't match.
- Call the workflow from the backend, on pull requests and on pushes to `master`.

Not in this change: scanning with Claude in CI (slice 9), and the frontend (slice 5).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reference-comparison`: CodeQL also runs in CI, and a comparison can use a report from CI.

## Impact

- **Backend:** gets a workflow that calls this repo's workflow. Its code doesn't change, but merging deploys it.
- **GitHub:** code scanning alerts appear in the backend's Security tab. Code scanning is free for public repos.
- **This repo:** the reusable workflow is called at `main`, so changing it changes what the backend runs.
