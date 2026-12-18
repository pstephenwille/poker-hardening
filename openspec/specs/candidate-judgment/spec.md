# candidate-judgment Specification

## Purpose

Decides whether each candidate is a real vulnerability, and makes sure that a candidate nobody judged is never mistaken for a safe one.

## Requirements

### Requirement: Give every judged candidate a verdict
The system SHALL give each judged candidate a verdict that says whether it is a vulnerability and explains why, and that includes a severity when it is one.

#### Scenario: Unprotected redirect
- **WHEN** a candidate's path has nothing that restricts the redirect destination
- **THEN** the verdict is that it is a vulnerability, with a severity and reasoning

#### Scenario: Adequately protected redirect
- **WHEN** a function on the path allows only addresses within the same app
- **THEN** the verdict is that it is not a vulnerability, with reasoning

#### Scenario: Inadequately protected redirect
- **WHEN** a function on the path tries to restrict the destination but still allows an address on another site
- **THEN** the verdict is that it is a vulnerability

### Requirement: Judge with the code along the path
The system SHALL base each verdict on the code of every function the path passes through, not only on the line that redirects.

#### Scenario: Protection is in another file
- **WHEN** the function that restricts the destination is in a different file from the redirect
- **THEN** that function's code is part of what is judged

### Requirement: Mark a candidate as unjudged when there is no verdict
The system SHALL mark a candidate as unjudged, with the reason, when the judge declines it or returns an incomplete answer, and SHALL continue with the remaining candidates.

#### Scenario: Judge declines a candidate
- **WHEN** the judge declines one of several candidates
- **THEN** that candidate is marked unjudged with the reason
- **AND** the other candidates are still judged

#### Scenario: Answer is cut off
- **WHEN** the judge's answer ends before the verdict is complete
- **THEN** the candidate is marked unjudged

### Requirement: Stop when the judge cannot be reached
The system SHALL stop the scan with an error when the judging service isn't available, for example because nobody is signed in.

#### Scenario: Nobody is signed in
- **WHEN** a scan has candidates to judge and nobody is signed in to the judging service
- **THEN** the scan fails with the judging service's own message
- **AND** no report is written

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
