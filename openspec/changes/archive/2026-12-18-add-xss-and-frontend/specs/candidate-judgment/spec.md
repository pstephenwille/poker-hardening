## ADDED Requirements

### Requirement: Judge each kind with its own instructions
The system SHALL ask Claude about each candidate with instructions written for its kind. The instructions for open redirects SHALL stay as they were, so that verdicts already stored are reused.

#### Scenario: An XSS candidate
- **WHEN** an `xss` candidate is judged
- **THEN** Claude is asked whether some input makes the browser run an attacker's script

#### Scenario: An open redirect question asked again
- **WHEN** an open redirect candidate is judged that was judged before this change
- **THEN** its stored verdict is reused
