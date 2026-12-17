# Tasks

Each task is one GitHub issue and one pull request. Work test-first, and make every task pass `pnpm check` and `pnpm typecheck`.

## 1. Follow values through cookies

- [x] 1.1 Plant a redirect to a cookie's value in the practice app, with a safe look-alike that uses a different cookie; verify with request tests that only the first leaves the app, and record both in `planted.json`
- [x] 1.2 Record cookie writes and reads, and connect them by name in the rule; verify that the practice app gives exactly the planted candidates, and with tests for constant, unknown and different names and for signed cookies
- [ ] 1.3 Follow calls to functions handed out as an object's properties; verify with tests for `{ same }`, `{ same: function }` and an object returned by a function
- [ ] 1.4 Tell the judge that calls without code were assumed to pass their input on; verify with a prompt test and that `pnpm verify:planted` gets every route right

## 2. Recognize sanitizers

- [ ] 2.1 Leave out paths through the result of a recognized sanitizer; verify with rule tests for a sanitized path and for one that also has a direct path
- [ ] 2.2 Read `recognized-sanitizers.json` and ignore an approval whose code has changed or is gone, saying so in the scan's output; verify with tests for an unchanged function, an edited one, an edited helper and a removed one
- [ ] 2.3 Add `pnpm approve-sanitizer`, which shows the code and asks for confirmation; verify with tests for yes, no, no terminal and an unknown function
- [ ] 2.4 Let Claude suggest a sanitizer for a cleared candidate, in the report and the scan's output; verify with tests that a suggestion changes nothing by itself and that an unknown function is dropped

## 3. Scan the real backend

- [ ] 3.1 Scan the backend from before its open redirect was fixed, and the fixed version; verify that the first gives a finding for the sign-in redirect and the second clears it, and document both commands and the approval steps in `README.md`
