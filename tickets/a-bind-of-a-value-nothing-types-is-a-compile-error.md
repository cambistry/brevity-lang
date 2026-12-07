---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-bind-of-a-value-nothing-types-is-a-compile-error
---
# A bind of a value nothing types is a compile error

From review of `fix-js-asks-a-type-for-a-bind-from-a-destructured-reply` (`ff74f570`), which
added to `notes/untyped-binds-take-their-value-s-type-2026-12-02.md`: "A value nothing types
(arithmetic on a lambda's reply) is bound untyped, on every target."

## Decision (2026-12-05, the user)

A bind with no type written, whose value's type nothing can know, is a compile error, on every
target. Not bound untyped. (As `fix-an-untyped-local-loses-its-inferred-type` asked: "where the
type can't be known, a compile error or warning, never a silently different value.")

```brevity
f = (x) -> x
r = f(n) + 1          \ error: 'r' needs a type: nothing gives this value's
r Integer = f(n) + 1  \ fine
```

## Work

- Replace the note's line with the decision.
- The check: where `typeUntypedBinds` leaves a data bind untyped because its value has no static
  type, refuse it, naming the bind, and saying to write its type. Bindings the note keeps untyped
  on purpose stay so: an actor, a function, `Anything`, a List of anything (nothing to decode by).
  Settle which side "a lambda's reply" falls on: an untyped lambda param makes `f(n)` untyped.
- `__tests__/functions/reply_untyped_names.test.js` ("is bound untyped where nothing types it",
  and the untyped-lambda cases above it) become compile-error tests, or get types written.
- Expect fallout in `kanban/bv` and the suite where untyped binds of untyped values compile today:
  write their types.

Done when the note says so, the error is tested (`compileSource(...).toThrow`, one source per
case), and the full suite and board tests are green.
