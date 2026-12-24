---
created: 2026-12-24
---
# A hold of an `if` of calls of several values fails at run time

From `a-destructure-of-an-if-of-calls-of-several-values-fails-at-run-time` (2026-12-24); on `main` too.

```brevity
pair = () -> { return 1, 2 }
@held = (n Integer) -> {
  ...t = if (n > 0) pair() else pair()
  a, b = t
  return a + b
}
```

`{ held: -1 }`: js `ex: "'_': the destructure got 2 values for 1"`, erlang `ex: error`, rust
`re: 3` (right).

That ticket lowers a destructure of an `if` to a destructure of a call of a function whose value
is the `if` (src/validate.js lowerDestructuredIfs), and leaves a hold (`...t = if …`) out: lowered
the same way, rust replies wrongly for a branch that's a tuple. A lambda's returned `if` of tuples,
inlined into the hold, is wrapped as one value (`vec![bv_val(&(if … { BvObject … }))]`), and the
else branch's named slot reads `null`:

```brevity
@lam = (n Integer) -> {
  f = () -> { return if (n > 0) (1, k: "a") else (2, k: "b") }
  ...t = f()
  return t.k
}
```

`{ lam: -1 }`: rust `re: null`; js and erlang `re: 'b'`. `__tests__/core_types/tuple_held_reads.test.js`
(`@branched`) is the hold of tuples that broke.

## Want

- `...t = if (c) pair() else other()` holds the branch's whole reply on every target.
- The rust gap fixed in the front end's lowering where it can be, not by a rust patch of a shared rule.
- A `front` test of the lowered form; one runtime test per target.

## Covered

By `a-destructure-of-an-if-of-calls-of-several-values-fails-at-run-time` (2026-12-24): an `if`
held whole (`...t = if …`) is marked `tuple` as a destructure's source is (src/call_types.js
markTupleIfs), and `@held` in its runtime test replies on every target. It closes with that one.
The lambda case (`t.k`) is no form: a tuple has no accessors
(notes/a-tuple-is-destructured-only-2026-12-24.md).
