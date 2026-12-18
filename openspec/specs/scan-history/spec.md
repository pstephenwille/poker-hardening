# scan-history Specification

## Purpose

Remembers each scan and its results, so that a scan can say what changed since the one before.

## Requirements

### Requirement: Record every scan
The system SHALL record each completed scan with the codebase's name, the commit that was scanned, whether the working copy had uncommitted changes, the judge model, when the scan started and where its report is. It SHALL record each of the scan's results with its fingerprint, verdict, severity, location and whether the verdict was reused.

#### Scenario: Scan of a git working copy
- **WHEN** a scan of a codebase in a git working copy completes
- **THEN** the scan is recorded with its commit and with whether there were uncommitted changes
- **AND** every result in the report is recorded with it

#### Scenario: Codebase outside git
- **WHEN** the scanned codebase isn't in a git working copy
- **THEN** the scan is recorded without a commit

#### Scenario: Scan that fails
- **WHEN** a scan stops with an error
- **THEN** nothing is recorded for it

### Requirement: Show what changed since the previous scan
The system SHALL print, after a scan, how many verdicts were reused, and which findings are new and which are gone compared with the previous recorded scan of the same codebase.

#### Scenario: First scan of a codebase
- **WHEN** a codebase is scanned for the first time
- **THEN** the output says there is no earlier scan to compare with

#### Scenario: A finding was fixed
- **WHEN** a finding of the previous scan is not a finding in this one
- **THEN** the output lists it as gone, with its location in the previous scan

#### Scenario: A new finding
- **WHEN** this scan has a finding that the previous scan didn't
- **THEN** the output lists it as new, with its location
