# Proposal

## Why

`poker-hardening` aims to find and eventually fix vulnerabilities in the poker-timer apps, and to teach how such a pipeline works. Before any stage is built in depth, one kind of vulnerability needs to pass through every stage, so that problems between stages show up while they are cheap to fix.

## What Changes

- Add a scan command that takes a codebase and looks for open redirects: places where a visitor's input decides where the browser is sent.
- Extract facts about the code, and query them for candidates.
- Ask Claude for a verdict on each candidate, giving it the code along the path.
- Write the results as a SARIF report, the standard format for analyzer results.
- Add a practice app with planted vulnerabilities and safe look-alikes, plus a list of the right answers, so the whole pipeline can be checked.

Not in this change, and planned as later slices: scanning the real backend (including the sign-in cookie rule and the recognized sanitizer list), the verdict cache, the CodeQL comparison, other kinds of vulnerability, and fixes.

## Capabilities

### New Capabilities

- `candidate-detection`: finds paths in a codebase from untrusted input to a risky operation.
- `candidate-judgment`: obtains a verdict on each candidate, and never treats a missing verdict as safe.
- `scan-report`: runs a scan and reports its results in SARIF.

### Modified Capabilities

None.

## Impact

- **New code:** the whole pipeline, since the repo holds only documents today.
- **New tools:** Soufflé 2.5 must be installed on the machine that runs scans.
- **Claude Code:** scans need it installed and signed in. They send code excerpts to Anthropic and count toward the owner's plan.
- **Poker-timer repos:** not changed or scanned by this change.
