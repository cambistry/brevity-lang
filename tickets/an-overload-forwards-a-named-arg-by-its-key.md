---
created: 2026-12-23
---
# Fix: an overload doesn't forward a named arg by its key

Found working `tuple-is-no-type`; on `main` (7a7073a6b) too.

Problem: an overload holding a function that takes a named param fails to compile, wherever it's
called or not:

```brevity
f = (a Integer, k: Text) -> a
g = (x Integer) -> x
h = (&f, &g)
@go = { return 1 }
```

`'f()' call doesn't match any function signature: (Integer, k: Text). Got 1 positional, named: __fwd1.`
And `h(1, k: "a")`: `An overload in parens doesn't match any function signature: (Integer, __fwd1: Text) | (Integer).`

## Cause

`src/parser.js` `forwarding` (~8457) renames each param of the forwarding lambda `__fwd<i>`, the
named ones included, and builds the named args by `p.key || p.name`: a named param written
`k: Text` has no `key`, so its arg goes as `__fwd1`, and the lambda's own signature shows it so.

## Expect

- A named param keeps its key in the lambda (`key: p.key || p.name`), only its local name renamed;
  the call forwards it by that key.
- A front test: an overload of a function with a named param, called by its key; a runtime test on
  every target.

## Closed (2026-12-29)

Merged into `a-name-is-taken-for-another-of-its-spelling`.
