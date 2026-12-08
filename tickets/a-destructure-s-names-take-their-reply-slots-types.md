---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-destructure-s-names-take-their-reply-slots-types
---
# A destructure's names take their reply slots' types

Step 4 of `investigate-every-name-is-typed`'s sequence (its Decision, 2026-12-08).

A destructure is a bind like any other: each name takes its slot's type. Untyped today when the
value is a call on an actor or a remote (`a, b = svc.f()`), a local of no known shape, or a
call: 28 test files, 16 items in the board.

Start by listing the remote functions (the board's dependencies' included) whose reply shape
isn't known from their service document: each blocks this and needs its reply declared or
inferred first. A name no slot types is a compile error at the name.

## Done (2026-12-08)

- Remote functions whose reply shape the document didn't give, the board's: `Tickets.for_edit`
  (its reply came from an untyped Dir-entry read). It declares `: (Text, Text | null)` now, and a
  declared reply shape types each value a multi-value reply gives (src/declared_returns.js).
  No test's dependency blocked.
- `destructureSlots` (src/validate.js), from `refuseUntypedBinds`: a Dir entry's read
  (`Text | null` twice), the actor's own function (inherited ones by their parent), a lambda,
  a name of a function type, an instance's method (its class, constructor clauses, supertypes),
  an actor-level destructure's held value, a value of a shape. A reply spreading a value of a
  known shape gives its slots (src/return_shapes.js). Past a known shape's positionals, an arity
  error; no slot, `'a' needs a type: nothing gives its slot one`.
- Item types are set after the body checks run (call types come late), so they type the reply's
  `ty` and the codegen, but a check like `t Text = x` of a destructured `x` isn't made yet.
- Built from `main`, beside `a-function-s-params-are-written` (Review): `return.test.js` and
  `implicit_return.test.js` type their lambdas' params as that ticket does.
- Found: `erlang-and-rust-a-destructure-of-an-instance-s-mixed-reply-miscounts` (Exterminate).
- Follow-up: `types-found-after-the-body-checks-are-checked` (To Do): the late item types are
  not seen by the body checks.
