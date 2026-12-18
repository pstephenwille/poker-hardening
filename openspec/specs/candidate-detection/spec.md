# candidate-detection Specification

## Purpose

Finds paths in a codebase along which untrusted input can reach a risky operation, so that each one can be judged.

## Requirements

### Requirement: Report open redirect candidates
The system SHALL report a candidate for each path along which a value from an HTTP request's query string can reach the destination of a redirect response.

#### Scenario: Input goes straight to a redirect
- **WHEN** a route redirects to a query string value
- **THEN** one open redirect candidate is reported, from where the value is read to the redirect

#### Scenario: Redirect to a fixed address
- **WHEN** a route redirects to an address written in the code
- **THEN** no candidate is reported for that redirect

#### Scenario: Unrelated method with the same name
- **WHEN** code passes a query string value to a method named `redirect` that does not send an HTTP redirect
- **THEN** no candidate is reported for that call

### Requirement: Follow values across functions and files
The system SHALL follow a value through variables, function arguments and function return values, including when the functions are in different files of the scanned codebase.

#### Scenario: Value passes through a function in another file
- **WHEN** a query string value is passed to a function in another file, and the function's result is used as a redirect destination
- **THEN** one candidate is reported
- **AND** its path includes the steps inside that function

### Requirement: Keep paths that contain a possible sanitizer
The system SHALL report a candidate even when a function on its path appears to check or clean the value, unless that function is a recognized sanitizer, because whether any other function is adequate is for the verdict to decide.

#### Scenario: Value is checked before the redirect
- **WHEN** a function that is not a recognized sanitizer checks a query string value and returns either that value or a fixed address, and the result is used as a redirect destination
- **THEN** one candidate is reported

### Requirement: Refuse a codebase that cannot be fully understood
The system SHALL stop with an error that names the problem when the codebase's configuration is missing or an import cannot be resolved, because scanning anyway could miss candidates without warning.

#### Scenario: Dependencies are not installed
- **WHEN** a scan runs on a codebase whose dependencies are not installed
- **THEN** the scan fails
- **AND** the error names the unresolved import and the file it is in

### Requirement: Follow values through cookies
The system SHALL follow a value from where it is written to a cookie to every place that reads a cookie of the same name.

#### Scenario: Redirect to a value kept in a cookie
- **WHEN** one route writes a query string value to a cookie, and another route redirects to that cookie's value
- **THEN** one candidate is reported, and its path includes both routes

#### Scenario: A different cookie
- **WHEN** a query string value is written to one cookie, and a route redirects to the value of a cookie with another name
- **THEN** no candidate is reported for that redirect

#### Scenario: A cookie whose name is only known when the app runs
- **WHEN** the name of a written or read cookie can't be worked out from the code
- **THEN** it is treated as if it could be any cookie, so that no path is missed

### Requirement: Leave out paths through a recognized sanitizer
The system SHALL NOT report a path that passes through the result of a recognized sanitizer for that kind of sink.

#### Scenario: Every path is sanitized
- **WHEN** a value reaches a redirect only through a recognized sanitizer
- **THEN** no candidate is reported

#### Scenario: Another path avoids the sanitizer
- **WHEN** a value reaches a redirect both through a recognized sanitizer and directly
- **THEN** a candidate is reported, and its path is the direct one
