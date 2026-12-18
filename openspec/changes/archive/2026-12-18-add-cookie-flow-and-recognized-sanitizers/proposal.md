# Proposal

## Why

The scanner reports nothing for the real backend, although its sign-in redirect depends on a visitor's input. The input leaves the code in a cookie and comes back in a later request, so its path is broken. Once that path is found, it will be reported and judged again on every scan, even though a person has already agreed that its sanitizer is adequate.

## What Changes

- Follow a value from where it is written to a cookie to where that cookie is read.
- Follow calls to functions that are handed out as an object's properties, as the backend's cookie sealer is.
- Keep a list of recognized sanitizers, and leave out paths that pass through one.
- Let Claude suggest a sanitizer when it clears a candidate. Only a person can approve one, with a command.
- Stop applying an approval as soon as the sanitizer's code changes.
- Plant cookie cases in the practice app.

Not in this change: storing verdicts between scans (slice 3), and sources other than the query string.

## Capabilities

### New Capabilities

- `sanitizer-approval`: how a person approves a sanitizer, and when that approval stops applying.

### Modified Capabilities

- `candidate-detection`: follows values through cookies, and leaves out paths through a recognized sanitizer.
- `candidate-judgment`: can suggest a sanitizer.

## Impact

- **Backend:** scanned but not changed. The version from before its open redirect was fixed should give a finding, and the fixed version should be cleared.
- **New file:** `recognized-sanitizers.json`, kept in this repo rather than in the apps, so that a fix to an app can never approve its own sanitizer.
