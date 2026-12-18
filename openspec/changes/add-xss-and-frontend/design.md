# Design

## The kind travels with the candidate

Soufflé's `sink(place, kind)` relation already has a kind, and so do the fingerprints and SARIF's `ruleId`. The rule now carries it to the end: `candidate(source, sink, kind)`. A value is blocked only by a sanitizer recognized for that kind, so one path can be cleared as an open redirect and still be reported as XSS. The rule file becomes `rules/taint.dl`, because it's no longer about redirects alone.

## Instructions for each kind

The instructions for open redirects stay byte for byte, because the verdict cache's key hashes them. XSS gets its own instructions: work out what the browser does with every possible value, as HTML or as a URL, and say whether some input runs a script.

## Browser sources and sinks are found by their types

Like Hono's, they're found by where TypeScript says the method is declared: in TypeScript's `lib.dom.d.ts` for the DOM, and in `react-router` for `useParams`. A method named `get` on any other object isn't a source. `dangerouslySetInnerHTML` is found by its JSX attribute name, on intrinsic elements like `<div>`.

## Navigation is two kinds

`location.assign(x)` sends the browser to `x`. An `https://evil.example` value is an open redirect, and a `javascript:` value runs a script in the app's origin. Claude judges the two questions separately, because the defense for one doesn't always cover the other. For example, checking for `http` or `https` stops `javascript:` but not `https://evil.example`.

## JSX attributes flow into props

`<Banner html={value} />` is a call in all but syntax. The extractor adds a flow from the attribute's value to where the component reads `html`: a destructured parameter `{ html }`, or `props.html`.

## The practice frontend is planted by component

The practice app's planted cases are named by route. The practice frontend's are named by component, with the kind, because one component can have both kinds. `planted.json` gives each case's right answer for each kind.

## CodeQL's own client-side queries

CodeQL already knows React and the DOM, so no model pack is needed. The comparison runs `js/xss` and `js/client-side-unvalidated-url-redirection` beside the Hono query, and maps each CodeQL rule to a kind.
