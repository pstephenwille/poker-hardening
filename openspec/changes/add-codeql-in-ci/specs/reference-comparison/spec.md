## ADDED Requirements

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
