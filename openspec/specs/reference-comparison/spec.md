# reference-comparison Specification

## Purpose

Check the scanner against CodeQL, a standard analyzer, by running both on the same code and listing which redirects each one reports.

## Requirements

### Requirement: Run the reference analyzer on the same code
The system SHALL run CodeQL on exactly the code that it scans, with a model of the web framework that the code uses, and keep CodeQL's report beside its own.

#### Scenario: Comparing the practice app
- **WHEN** the practice app is compared
- **THEN** CodeQL's report is kept in the same folder as the scanner's report

#### Scenario: CodeQL is not installed
- **WHEN** a comparison starts and CodeQL is not installed
- **THEN** it stops before scanning, with a message that says how to install it

### Requirement: Teach the reference analyzer about Hono
The system SHALL give CodeQL Hono's query string input as a source and the destination of Hono's redirect as a sink, so that CodeQL can report open redirects in Hono apps.

#### Scenario: A redirect straight to a query string value
- **WHEN** CodeQL analyzes a Hono route that redirects to a query string value
- **THEN** CodeQL reports an open redirect at that route

### Requirement: Compare results by redirect
The system SHALL list every redirect that either analyzer reported, matched by its file and line, with the scanner's outcome and whether CodeQL reported it.

#### Scenario: Both report it
- **WHEN** the scanner has a finding at a redirect and CodeQL reports the same redirect
- **THEN** the comparison lists it once, as reported by both

#### Scenario: Only the scanner reports it
- **WHEN** the scanner has a finding that CodeQL doesn't report
- **THEN** the comparison lists it as missed by CodeQL

#### Scenario: Only CodeQL reports it
- **WHEN** CodeQL reports a redirect that the scanner cleared, or that was never a candidate
- **THEN** the comparison lists it with the scanner's outcome, or with no candidate

### Requirement: Run the reference analyzer in CI
The system SHALL offer a workflow that other repos call to run CodeQL, with the Hono model, on their code. The workflow SHALL record the commit it analyzed in the report, upload the report to GitHub code scanning, and keep it as a workflow artifact.

#### Scenario: A push to the backend
- **WHEN** a commit is pushed to the backend's `master` branch
- **THEN** CodeQL's alerts for that commit appear in the backend's Security tab, and its report can be downloaded from the run

### Requirement: Compare with a report from CI
The system SHALL compare the scanner's results with a CodeQL report from CI when one is given, instead of running CodeQL, and only when the report is for the commit being scanned.

#### Scenario: The report is for the scanned commit
- **WHEN** a comparison is given a report for the commit that the scanned directory is at, with nothing changed
- **THEN** it compares the scanner's results with that report, matching the report's paths to the scanned directory, and keeps a copy of the report with the scanner's

#### Scenario: The report is for another commit
- **WHEN** a comparison is given a report for a different commit, or the scanned directory has uncommitted changes
- **THEN** it stops before scanning, and says which commit the report is for

#### Scenario: The report doesn't say which commit
- **WHEN** a comparison is given a report that doesn't name a commit
- **THEN** it stops before scanning, and says that the report must come from the workflow

### Requirement: Compare client-side results
The system SHALL also run CodeQL's own queries for client-side XSS and client-side redirects, and match results by kind as well as by file and line.

#### Scenario: A navigation that both report
- **WHEN** the scanner has an `xss` finding and an `open-redirect` finding at one `location.assign`, and CodeQL reports both
- **THEN** the comparison lists that line twice, once for each kind, each as reported by both
