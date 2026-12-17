# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Keep paths that contain a possible sanitizer
The system SHALL report a candidate even when a function on its path appears to check or clean the value, unless that function is a recognized sanitizer, because whether any other function is adequate is for the verdict to decide.

#### Scenario: Value is checked before the redirect
- **WHEN** a function that is not a recognized sanitizer checks a query string value and returns either that value or a fixed address, and the result is used as a redirect destination
- **THEN** one candidate is reported
