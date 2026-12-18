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
