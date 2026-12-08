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

## Rejected (the user, 2026-12-07)

The branch (`t/a-bind-of-a-value-nothing-types-is-a-compile-error`, c20c3a6a) adds
`refuseUntypableBinds`, a second, partial inference: it traces syntax from untyped params (up to
4 calls deep) to decide what nothing can type. Two places then decide a value's type, and what
the compiler can't type for another reason (a construction, a call replying a function) is still
bound untyped with no error, the silently different value the decision rules out. The depth
limit lets a fifth level through the same way.

Wanted: the check where the Work section put it. Every data bind `typeUntypedBinds` leaves
untyped is refused, except the kinds kept untyped on purpose (an actor, a function, `Anything`,
a List of anything). The inference gaps that surfaces are fixed or filed, never left silent. The
tests, the error's wording and the note's line can stay. Moved to To Do.

## Blocked

Waits on the user, as `parallel-assignment-declares-public-cells` does: `review.mjs` brings `main`
up to `origin/main`, and local `main` has diverged (the user's unpushed `a527fd8d`, "Board sync
with a hub peer", plus an uncommitted edit to notes/tuple-is-a-form-2026-12-07.md). Push `main`,
or say whether I may rebase it.

Done, on `t/a-bind-of-a-value-nothing-types-is-a-compile-error` (1d690c1a, on 9b7b43b9): the
refusal of every bind left untyped, and the gaps it exposed closed. Full suite and board tests
green on 2026-12-07. Next: `node kanban/review.mjs a-bind-of-a-value-nothing-types-is-a-compile-error
--test "npm run test && npm run test:board"` (the board's bv sources compile through it).

Filed from it: `an-anything-replied-through-a-function-stays-an-anything`,
`a-bind-of-a-reply-of-several-values-takes-its-shape`, `a-file-binding-takes-its-value-s-type`,
`rust-inliners-drop-statements-they-don-t-generate`,
`an-untyped-bind-of-anything-is-tagged-only-on-rust`.
