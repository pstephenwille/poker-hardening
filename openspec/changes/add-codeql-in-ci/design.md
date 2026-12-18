# Design

## One way to run CodeQL

The workflow runs `pnpm analyze-with-codeql`, the same code that `pnpm compare` uses. The query, the model pack and the CodeQL options stay in one place. The code needs only Node, so the workflow doesn't install this repo's packages.

## A reusable workflow, called at `main`

The CodeQL setup belongs to this project, not to the backend. A reusable workflow (`workflow_call`) keeps it here. The backend's workflow is a few lines that call it and grant `security-events: write`, which uploading to code scanning needs.

It's called at `main`, not pinned to a commit. This is a learning project with one owner, and a pin would need a backend PR for every change here.

GitHub's ready-made CodeQL action isn't used. Its default setup doesn't know Hono, and it loads model packs only from a registry.

## The whole repo is analyzed

CI runs CodeQL on the whole backend repo, so the report's paths are relative to the repo root, like `packages/api/src/app.ts`. GitHub needs those paths to show alerts on the right files.

The scanner works on one directory, like `packages/api`. A comparison with a downloaded report keeps only results inside that directory, and removes the directory from their paths.

## The report names its commit

CodeQL's report doesn't say which commit it analyzed. The workflow adds it as SARIF's `versionControlProvenance`, with the repo URL and the commit. A comparison refuses a report whose commit isn't the scanned directory's, or a directory with uncommitted changes. Otherwise, shifted lines would show up as redirects that only one analyzer reports.
