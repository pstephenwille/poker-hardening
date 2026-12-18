## ADDED Requirements

### Requirement: Compare client-side results
The system SHALL also run CodeQL's own queries for client-side XSS and client-side redirects, and match results by kind as well as by file and line.

#### Scenario: A navigation that both report
- **WHEN** the scanner has an `xss` finding and an `open-redirect` finding at one `location.assign`, and CodeQL reports both
- **THEN** the comparison lists that line twice, once for each kind, each as reported by both
