# Design

## Summaries, as in IFDS

This is the standard way to make calls context-sensitive in Datalog, from the IFDS framework that CodeQL's data flow also builds on. `sameLevel(start, place)` is what a start reaches without leaving its function. At a call, a value crosses to the result only if the callee's parameter reaches the returned value in its own `sameLevel`. That's a summary of the callee, computed once and used at every call.

Reach from a source has two phases. While a value hasn't been passed into any call, it can return to every caller of its function (`escapes`), because nothing passed it in. Once it's passed into a call (`entered`), it can only come back out through a summary.

## Cookies stay global

A cookie written in one request and read in another joins two handlers that don't call each other. It stays an ordinary step.

## Paths shown

A candidate's steps are still chosen from every step whose ends are both reached from the source. A step out of a function to another call can't be on a candidate's path, because that call's result isn't reached.
