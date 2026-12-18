# Proposal

## Why

The scanner followed a value into a function and back out to every call of that function. In the real frontend, a URL value going into tournament requests appeared to reach the sign-out redirect, because both responses pass through the shared helper `parseLeniently`. Claude cleared all four candidates, but each one cost a Claude call, and a cheaper judge might not. CodeQL doesn't report them, because it matches each call with its own return.

## What Changes

- The extractor records flows into a function's parameters and out of its result with the call that made them. A JSX attribute into a prop counts as a call.
- The Soufflé rule summarizes what each parameter reaches in its function, and returns a value only at the call that passed it in.
- A value that starts inside a function still reaches every caller, and a value passed into a function still reaches a sink inside it.
- The practice frontend gets a planted case shaped like `parseLeniently`.

## Capabilities

### Modified Capabilities

- `candidate-detection`: calls are context-sensitive.

## Impact

Existing candidates keep the same paths, so stored verdicts are reused.
