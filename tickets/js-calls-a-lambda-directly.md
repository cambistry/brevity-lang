---
created: 2026-12-04
---
# js should call a lambda directly, not as a message to itself

The rest of `js-calls-a-local-function-directly`.

Today: that ticket calls a private function of one clause directly (its `#nameFn` method) when its
reply is a scalar or a List of scalars, the call by name and by reference (`&f` to a List function):
the bv board's CPU over its keys fell from 389 ms to 281 ms, messaging from ~30% to ~19%
(`node kanban/profile-bv.mjs`).

Today: these are still messages:
- **A lambda written in place** (`List.map(xs) (x) -> …`, one call per element): it is an arm of
  `#dispatch`, not a method, so a direct call needs it generated as one, keeping its captures
  (`restoreCaptures`) and its address's `(:from)`.
- **A reply in wire form:** a typed value, named fields, a List of those. Its method builds the
  wire form, which only the reply's tags read back; a direct call needs the arm's tag (`tyLine`)
  or a method that returns the in-process value.
- An overload (chosen by its args at dispatch) and a silent call (not waited on) stay messages.

Expect: a lambda is called directly, and so is a function whose reply is in wire form.
