# Poker Hardening

Finds security weaknesses in the poker-timer apps and, over time, fixes them automatically.

## Language

### Data flow

**Source**:
A place where untrusted data enters a target app, such as a query string, request body, cookie or header.
_Avoid_: Input, entry point

**Sink**:
A place where data lands and has a consequence that an attacker who controls the data could abuse, such as a redirect, a raw SQL query or rendered HTML.
_Avoid_: Dangerous call, hotspot

**Sink kind**:
The harm a sink can do with an attacker's data: an open redirect, which sends the browser to another site, or cross-site scripting (XSS), which runs a script in the app. One sink can be of several kinds, like a browser navigation, which can do both.
_Avoid_: Vulnerability type, category

**Sanitizer**:
Code on the path between a source and a sink that makes the data safe for that sink, such as validation, escaping or an allowlist.
_Avoid_: Guard, filter, validator

**Vulnerability**:
A path from a source to a sink with no adequate sanitizer on it.
_Avoid_: Bug, issue

### Analysis

**Fact**:
A recorded statement about a target's code at one commit, such as "this symbol is defined here" or "this value flows into that call".
_Avoid_: Index entry, metadata

**Fact database**:
All the facts extracted from one target at one commit, kept so they can be queried.
_Avoid_: Index, code database, snapshot

**Recognized sanitizer**:
A sanitizer a person has approved as adequate for a given kind of sink. The approval lasts only while its code stays the same.
_Avoid_: Trusted function, allowlisted function

**Candidate**:
A path from a source to a sink with no recognized sanitizer on it, not yet judged.
_Avoid_: Alert, match, hit

**Verdict**:
The judgment of whether a candidate is a vulnerability, with its severity and reasoning.
_Avoid_: Result, triage, score

**Unjudged candidate**:
A candidate with no verdict, because the judge declined or gave no usable answer. It is never treated as safe.
_Avoid_: Skipped, cleared, unknown

**Finding**:
A candidate whose verdict is that it is a vulnerability.
_Avoid_: Alert, issue, problem

**Scan**:
One pass of the pipeline over a target at one commit, from extracting facts to the report.
_Avoid_: Run, job, analysis

**Reused verdict**:
A verdict from an earlier scan, applied again because the judge would have been asked exactly the same question.
_Avoid_: Cached result, stale verdict

**Reference analyzer**:
An established external analyzer (CodeQL) run on the same commit, whose findings are compared with this pipeline's to show what it misses or adds.
_Avoid_: Oracle, benchmark, ground truth

### Scope

**Target**:
One of the poker-timer apps that is scanned: the backend or the frontend.
_Avoid_: Project, site

**Hardening**:
Removing vulnerabilities from a target.
_Avoid_: Securing, patching

**Practice app**:
A small app scanned in place of a target, whose right answers are known in advance.
_Avoid_: Test app, demo, sample

**Planted vulnerability**:
A vulnerability written into the practice app on purpose, to check that the pipeline finds it.
_Avoid_: Fake bug, seeded bug
