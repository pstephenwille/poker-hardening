# Spec Delta

## ADDED Requirements

### Requirement: Suggest a sanitizer
The system SHALL let the judge name one function that makes a cleared candidate safe, and SHALL show it as a suggestion together with the command that approves it. A suggestion SHALL have no other effect.

#### Scenario: A function makes the path safe
- **WHEN** a candidate is cleared because of a function on its path
- **THEN** the report and the scan's output suggest that function

#### Scenario: Suggestions are not approvals
- **WHEN** a function was suggested but not approved, and the codebase is scanned again
- **THEN** the candidate is reported and judged again

#### Scenario: The suggestion names something that isn't there
- **WHEN** the judge names a function that isn't in the code it was shown
- **THEN** the suggestion is dropped, and the verdict stands
