# Design

## Context

In the backend, `returnTo` takes this route: `/login` reads it, passes it through `sanitizeReturnTo` and `signinCookies.seal`, and writes it with Hono's `setCookie`. `/callback` reads it with `getCookie`, passes it to `completeSignin`, and redirects to the result.

Two links are missing today. Nothing connects `setCookie` to `getCookie`. And `seal` is handed out in `return { seal, open }`, so the extractor doesn't see which function is called and treats it as outside code. `completeSignin` is passed in as a parameter. Its code can't be found from the call, so it is assumed to pass its input on, which keeps the path intact.

## Goals / Non-Goals

**Goals:**

- Nothing in the scanner is specific to the backend.
- A wrong or outdated approval can't hide a path without anyone noticing.

**Non-Goals:**

- Working out which function a parameter refers to.
- Cookies set or read without Hono's helpers.

## Decisions

### Cookies are connected by name, in the rule

Two new relations, `cookieWrite(name, place)` and `cookieRead(name, place)`, are recorded for Hono's four cookie helpers. The rule joins them:

```prolog
movesTo(from, to) :- flow(from, to).
movesTo(written, read) :- cookieWrite(name, written), cookieRead(name, read).
```

The name comes from its type, so a constant such as `SIGNIN_COOKIE` works. A name that can't be worked out is recorded as `*` and matches every cookie. The alternative, a rule that says `seal` and `open` are opposites, would only have worked for this backend.

### Approvals are stored with a fingerprint of the code

`recognized-sanitizers.json` holds one entry per approval:

| Field | Example |
|---|---|
| `codebase` | the `name` in the scanned app's `package.json` |
| `file`, `functionName` | `src/auth/return-to.ts`, `sanitizeReturnTo` |
| `sinkKind` | `open-redirect` |
| `codeFingerprint` | a hash of the function and everything it uses |
| `approvedOn` | `2026-12-17` |

This week's bug shows why the fingerprint matters: `sanitizeReturnTo` looked adequate and wasn't. If someone edits an approved function, its approval lapses until a person looks again.

The file lives here and not in the apps. Later slices will let the pipeline change the apps, and it must not be able to approve its own work.

### The sanitizer's result blocks the path

The extractor records each call to a recognized function as `recognizedSanitizer(place, kind)`, and the rule doesn't continue from there. Only the result is trusted: the same input used elsewhere still flows.

### Approving needs a terminal

`pnpm approve-sanitizer <directory> <file> <function>` prints the code and asks for a typed `yes`. It refuses to run without a terminal, so neither CI nor an agent's script can approve by accident. That is a guard against mistakes, not a security boundary: anyone who can edit the file can add an entry, and a pull request then shows it.

### The judge is told about missing code

The prompt says that a call whose code isn't shown was assumed to pass its input on. Otherwise the judge might treat `completeSignin` as a check, or as a mistake in the path.

## Risks / Trade-offs

- [A wrong approval hides a real vulnerability] → A person sees the code first, the entry is reviewed in a pull request, and it lapses when the code changes. The CodeQL comparison in slice 4 doesn't use this list, so it is a second check.
- [A formatting change makes an approval lapse] → Accepted. Approving again takes seconds.
- [Treating unknown cookie names as any cookie adds candidates] → Claude clears them.
