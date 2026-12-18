## ADDED Requirements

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
