## ADDED Requirements

### Requirement: Return a value only to the call that passed it in
The system SHALL follow a value that goes into a function at one call back out only at that call, not at other calls of the same function. A value that starts inside a function SHALL reach every call of it.

#### Scenario: A helper shared by input and a navigation
- **WHEN** one component passes a query string value through a helper and renders the result as text, and another passes a fixed address through the same helper to a navigation
- **THEN** there is no candidate

#### Scenario: A source inside a helper
- **WHEN** a helper reads the page's URL and returns it, and two components navigate to its result
- **THEN** both navigations are candidates
