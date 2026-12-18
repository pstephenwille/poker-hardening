## ADDED Requirements

### Requirement: Report each kind as its own rule
The system SHALL describe each kind as its own SARIF rule, with its CWE, and give each result the rule of its kind.

#### Scenario: An XSS finding
- **WHEN** an `xss` candidate is a finding
- **THEN** its result has rule `xss`, which links to CWE-79
