## ADDED Requirements

### Requirement: Reuse a verdict for the same question
The system SHALL reuse a stored verdict, instead of asking the judge, when a candidate would be judged with exactly the same instructions, code, path and judge model as a candidate judged before. A reused verdict SHALL be marked as reused in the report.

#### Scenario: Nothing changed
- **WHEN** a codebase is scanned twice and nothing on a candidate's path changed in between
- **THEN** the second scan doesn't ask the judge about that candidate
- **AND** it gives the candidate the same verdict, marked as reused

#### Scenario: Code on the path changed
- **WHEN** code that the judge is shown for a candidate changes between two scans
- **THEN** the second scan asks the judge again

#### Scenario: A different judge model
- **WHEN** the judge model is not the one that gave the stored verdict
- **THEN** the judge is asked again

#### Scenario: No verdict last time
- **WHEN** a candidate was unjudged in the previous scan
- **THEN** the next scan asks the judge again

### Requirement: Stop when the database cannot be reached
The system SHALL stop before scanning, with a message that says how to start the database, when the database that holds verdicts and scans isn't available.

#### Scenario: Database not running
- **WHEN** a scan starts and the database isn't running
- **THEN** the scan fails with a message that says how to start it
- **AND** the judge is not asked anything

## MODIFIED Requirements

### Requirement: Suggest a sanitizer
The system SHALL let the judge name one function that makes a cleared candidate safe, and SHALL show it as a suggestion together with the command that approves it. A suggestion SHALL have no other effect.

#### Scenario: A function makes the path safe
- **WHEN** a candidate is cleared because of a function on its path
- **THEN** the report and the scan's output suggest that function

#### Scenario: The suggestion names something that isn't there
- **WHEN** the judge names a function that isn't in the code it was shown
- **THEN** the suggestion is dropped, and the verdict stands

#### Scenario: Suggestions are not approvals
- **WHEN** a function was suggested but not approved, and the codebase is scanned again
- **THEN** the candidate is reported again, with a verdict
