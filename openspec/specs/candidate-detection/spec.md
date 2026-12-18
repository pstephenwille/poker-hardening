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

### Requirement: Report candidates of every kind
The system SHALL give every sink a kind, `open-redirect` or `xss`, and report a candidate for each kind that a source's value can reach. A recognized sanitizer SHALL only clear the kind it was approved for.

#### Scenario: A sink of two kinds
- **WHEN** a query string value reaches `location.assign`
- **THEN** there is one candidate of kind `open-redirect` and one of kind `xss`, along the same path

#### Scenario: A sanitizer for another kind
- **WHEN** a value goes through a function approved as a sanitizer for open redirects, then reaches an HTML sink
- **THEN** the `xss` candidate is still reported

### Requirement: Find input and sinks in the browser
The system SHALL treat values read from the page's URL as sources: `URLSearchParams.get` and `getAll`, `location.search`, `location.hash` and `location.href`, and React Router's `useParams()`. It SHALL treat HTML written into the page as `xss` sinks, and browser navigation as sinks of both kinds. It SHALL NOT treat JSX attributes such as `href` as sinks.

#### Scenario: HTML from the query string
- **WHEN** a query string value is set as `dangerouslySetInnerHTML`'s `__html`
- **THEN** it is an `xss` candidate

#### Scenario: Text from the query string
- **WHEN** a query string value is rendered as a JSX child
- **THEN** it is not a candidate, because React escapes it

#### Scenario: A link from the query string
- **WHEN** a query string value is a link's `href`
- **THEN** it is not a candidate

### Requirement: Follow values through JSX props
The system SHALL follow a value from a JSX attribute to the matching prop inside the component, whether the component destructures its props or reads them from a props object.

#### Scenario: HTML passed to a component
- **WHEN** a query string value is passed as `<Banner html={value} />` and `Banner` sets `html` as `dangerouslySetInnerHTML`
- **THEN** it is an `xss` candidate whose path goes through the attribute and the prop

### Requirement: Load a config that references others
The system SHALL load a codebase whose `tsconfig.json` lists no files of its own and references other configs, with the files of every referenced config.

#### Scenario: Vite's React template
- **WHEN** `tsconfig.json` has `"files": []` and references `tsconfig.app.json`
- **THEN** the files that `tsconfig.app.json` includes are scanned

### Requirement: Return a value only to the call that passed it in
The system SHALL follow a value that goes into a function at one call back out only at that call, not at other calls of the same function. A value that starts inside a function SHALL reach every call of it.

#### Scenario: A helper shared by input and a navigation
- **WHEN** one component passes a query string value through a helper and renders the result as text, and another passes a fixed address through the same helper to a navigation
- **THEN** there is no candidate

#### Scenario: A source inside a helper
- **WHEN** a helper reads the page's URL and returns it, and two components navigate to its result
- **THEN** both navigations are candidates
