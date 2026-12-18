# sanitizer-approval Specification

## Purpose

Lets a person decide which sanitizers the scanner may trust, and makes sure that the decision only covers the code that the person saw.

## Requirements

### Requirement: Only a person approves a sanitizer
The system SHALL add a recognized sanitizer only through a command that a person runs, which shows the sanitizer's code and asks for confirmation.

#### Scenario: Approving
- **WHEN** a person runs the command for a function and confirms
- **THEN** the function is a recognized sanitizer for that codebase and kind of sink

#### Scenario: Changing their mind
- **WHEN** a person runs the command and does not confirm
- **THEN** nothing is approved

#### Scenario: No person is present
- **WHEN** the command runs without a terminal to answer in
- **THEN** it fails and approves nothing

#### Scenario: Function not found
- **WHEN** the named function isn't in the codebase
- **THEN** the command fails and names what it couldn't find

### Requirement: An approval covers only the code that was approved
The system SHALL stop applying an approval when the code of the function, or of any function or constant it uses, has changed, and SHALL say so when scanning.

#### Scenario: The sanitizer was edited
- **WHEN** an approved function's code changes and the codebase is scanned
- **THEN** paths through it are reported as candidates again
- **AND** the scan says that the approval no longer applies

#### Scenario: A helper was edited
- **WHEN** a function or constant that the approved function uses changes
- **THEN** the approval no longer applies

#### Scenario: The sanitizer is gone
- **WHEN** an approved function no longer exists
- **THEN** the scan completes and says that the approval no longer applies
