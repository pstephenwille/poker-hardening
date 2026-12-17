# Follow CodeQL's design: extract facts, then query them with Datalog

A TypeScript extractor records facts about a target's code at one commit, and each kind of vulnerability is a Soufflé Datalog rule over those facts. For two small repos this is more machinery than the job needs: walking the code directly in TypeScript would find the same paths. We chose it because the main purpose of this project is to learn how enterprise analyzers work, and this is the design CodeQL uses. The syntax tree itself is rebuilt on every run and never stored, because parsing repos this size takes seconds.

## Considered Options

- **Walk the code directly in TypeScript:** the simplest option, with no facts and no second language. It would skip the pieces we most want to learn.
- **Facts in SQLite, queried with recursive SQL:** one familiar tool, but no major analyzer works this way, and the rules would be harder to compare with CodeQL's.
- **A code property graph (Joern's approach):** a real alternative used in industry, but further from CodeQL, which is our reference analyzer.
- **CodeQL itself as the engine, with Claude on top:** the fastest route to automatic fixes. It would leave us building only the Claude steps. CodeQL is used as the reference analyzer instead.
- **An extractor in Rust:** faster, but it has no TypeScript type checker, so it couldn't tell that a `redirect` call belongs to Hono.

## Consequences

- Soufflé must be installed wherever the pipeline runs.
- Data that leaves the code and comes back, such as a value stored in a cookie, needs a hand-written flow rule.
- A new kind of vulnerability needs a new rule, plus new facts if the extractor doesn't record what the rule needs.
