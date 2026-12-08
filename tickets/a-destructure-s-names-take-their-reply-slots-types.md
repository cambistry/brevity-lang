---
created: 2026-12-08
---
# A destructure's names take their reply slots' types

Step 4 of `investigate-every-name-is-typed`'s sequence (its Decision, 2026-12-08).

A destructure is a bind like any other: each name takes its slot's type. Untyped today when the
value is a call on an actor or a remote (`a, b = svc.f()`), a local of no known shape, or a
call: 28 test files, 16 items in the board.

Start by listing the remote functions (the board's dependencies' included) whose reply shape
isn't known from their service document: each blocks this and needs its reply declared or
inferred first. A name no slot types is a compile error at the name.
