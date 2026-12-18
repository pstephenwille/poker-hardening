# scan-report Specification

## Purpose

Runs a scan from the command line and reports its results in a standard format that people and other security tools can read.

## Requirements

### Requirement: Scan a codebase on request
The system SHALL provide a command that scans the codebase in a given directory, prints how many findings, cleared candidates and unjudged candidates there were, and says where the report is.

#### Scenario: Completed scan
- **WHEN** a scan of a valid codebase completes
- **THEN** the three counts and the report's location are printed

#### Scenario: Scanned codebase is untouched
- **WHEN** a scan completes
- **THEN** no file in the scanned codebase has been added, changed or removed

### Requirement: Write a SARIF report
The system SHALL write each completed scan's results to a file that is valid SARIF 2.1.0.

#### Scenario: Scan with candidates
- **WHEN** a scan with candidates completes
- **THEN** the report is valid SARIF 2.1.0 and has one result per candidate
- **AND** each result gives the location of the redirect and every step of the path

#### Scenario: Scan with no candidates
- **WHEN** a scan finds no candidates
- **THEN** the report is valid SARIF 2.1.0 with an empty list of results

### Requirement: Distinguish findings, cleared and unjudged candidates
The system SHALL report findings as failures, cleared candidates as passes and unjudged candidates as open, each with the verdict's reasoning or the reason it is unjudged.

#### Scenario: One of each
- **WHEN** a scan ends with a finding, a cleared candidate and an unjudged candidate
- **THEN** the report marks them as a failure, a pass and open, in that order of meaning
- **AND** only the finding has a severity level

### Requirement: Identify the same candidate across scans
The system SHALL give each result a fingerprint that depends on the code along its path and not on line numbers.

#### Scenario: Unrelated lines are added above
- **WHEN** blank lines are added above a candidate's code and it is scanned again
- **THEN** its fingerprint is unchanged

#### Scenario: Code on the path changes
- **WHEN** a function on a candidate's path is edited and it is scanned again
- **THEN** its fingerprint is different

### Requirement: Keep the evidence behind each scan
The system SHALL keep the facts and query results of each scan beside its report, in files a person can open and read.

#### Scenario: Inspecting a scan
- **WHEN** a scan completes
- **THEN** its facts, its query results and its report are together in a folder for that scan
- **AND** earlier scans' folders are unchanged

### Requirement: Report each kind as its own rule
The system SHALL describe each kind as its own SARIF rule, with its CWE, and give each result the rule of its kind.

#### Scenario: An XSS finding
- **WHEN** an `xss` candidate is a finding
- **THEN** its result has rule `xss`, which links to CWE-79
