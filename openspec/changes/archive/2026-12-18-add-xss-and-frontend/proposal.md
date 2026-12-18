# Proposal

## Why

The scanner knows one kind of vulnerability, the open redirect, and has only scanned the backend. The frontend is a React app. Its typical risk is cross-site scripting (XSS, CWE-79): a visitor's input written into the page as HTML, or used as a `javascript:` URL that the browser runs.

The CodeQL comparison suggested no other kind: CodeQL found nothing in the backend that the scanner missed. So this slice adds XSS and the frontend, and turns "one kind" into "any number of kinds" along the way.

## What Changes

- Every stage carries the sink's kind: the Soufflé rule, the question to Claude, and the SARIF rule. Open redirects keep their exact instructions, so verdicts already in the database stay valid.
- New browser sources: query string and hash values (`URLSearchParams.get`, `location.search`, `location.hash`, `location.href`) and React Router's `useParams()`.
- New sinks of kind `xss`: HTML written into the page (`dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`).
- Browser navigation (`location.assign`, `location.replace`, assigning `location.href`, `window.open`) is a sink of both kinds: an attacker's `https:` URL is an open redirect, and a `javascript:` URL is XSS.
- JSX attributes like `href` aren't sinks: React 19 blocks `javascript:` URLs there, and a link needs a click.
- Values are followed from a JSX attribute into the component's props.
- A codebase whose `tsconfig.json` only references other configs, as Vite's React template sets it up, can be loaded.
- A practice frontend, with planted XSS and safe look-alikes, sits beside the practice app.
- The CodeQL comparison also runs CodeQL's own client-side XSS and redirect queries, which already know React and the DOM, and matches results by kind.
- The real frontend is scanned and compared, and the results are recorded.

Not in this change: values from API responses as sources (stored XSS), and CodeQL in the frontend's CI.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `candidate-detection`: sinks have kinds, browser sources and sinks, JSX props, configs with references.
- `candidate-judgment`: instructions for each kind.
- `scan-report`: a SARIF rule for each kind.
- `reference-comparison`: CodeQL's client-side queries, and matching by kind.

## Impact

- **Scanned apps:** not changed.
- **Verdict cache:** open redirect questions are unchanged, so their verdicts are reused.
- **New practice code:** `practice-frontend/`, a pnpm workspace package with React 19 and React Router.
