---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/40b34661c5a9a986a521fe9e1c7baced5fdb422d
---
# Fix: a destructure short of values is a named runtime error

Found in `npm-run-test-browser-and-address-any-failures`, unskipping
`__tests__/core_types/structure.test.js`'s deferred cases (their inputs now carry `ty`, so they
reach the destructure). On js, erlang and rust:

- `a, b, c = args` with two values fails with a bare `ex: { test: 'error' }`.
- `:a, :b, :c = args` with no `c` isn't caught: it binds and replies `result: 1`. Silent
  acceptance.

Want: both are a runtime error that says so (the tests expect `'destructure error'`; settle the
wording), on every target, and the two tests unskipped.

## Decision (2026-12-01, the user)

The error names the missing slot: e.g. `'c': the destructure got 2 values for 3` for a
positional one, `'c': no field c to destructure` for a named one. The tests' `'destructure
error'` changes to match.
