---
created: 2026-12-02
---
# Fix: a `T | null` value bound to `T` takes null unchecked

Found writing `opre-keeps-every-fault`. On js and erlang:

```brevity
@first = (k Integer) -> {
  xs List[Integer] = []
  v Integer = List.at(xs, k)
  return v
}
```

`@first(0)` replies `re: [null], ty: ['Integer']`: `List.at` gives `Integer | null`, and the bind
to `Integer` neither refuses it at compile time nor checks it at run time. The same read inside a
class instance's function fails `as Integer: got null`, as expected.

Decide: a compile error (a nullable bound to a non-null type without `??` or a guard), or the
bind's `as` check at run time on every target; then a test on js, erlang and rust.

## Decision (2026-12-03, the user: option 3)

Honest types, caught at compile time; `as T` is the one checked narrowing.

- **A read that can miss is nullable.** `List.at`, `List.first`, `List.last` and `find` on a
  `List[T]` give `T?` (`src/list_methods.js`, today `returns: 'Element'`), as `[]` does
  (`notes/bracket-access-2026-11-30.md`). On a `List[T?]` they give `T?` too: a null element and
  a missing one aren't told apart, and needn't be.
- **A `List[T]` holds no null:** a null put in one is a compile error, or a run-time error where
  it arrives untyped.
- **Using a `T?` as a `T` is a compile error:** a bind typed `T` (`v Integer = List.at(xs, k)`),
  arithmetic, a `T` param, a field or call on it, a typed slot. An untyped bind takes `T?` and
  carries it on (this changes
  `notes/untyped-binds-take-their-value-s-type-2026-12-02.md`, which leaves a list's element
  untyped).
- **`as T` is the assertion, written where it's made:** `v = List.at(xs, k) as Integer` compiles
  and checks for null at run time, failing `as Integer: got null`. A bind's type only declares;
  it never narrows (amended 2026-12-03, the user: a typed bind taking a `T?` "looks like a
  compiler error"). `??` gives a default where one is wanted. A class instance's bind, which
  fails `as Integer: got null` at run time today, becomes the same compile error.
- **`#{x}` of a null is the empty string,** on every target. Every interpolated type has a
  representation, and `""` is null's; a `T?` interpolates without a check. Today js gives
  `"null"` (`_bv_str`, `src/codegen/javascript/preambles.js`).

Work:
- A note in `notes/` stating the rule (it outlasts the ticket), and the untyped-binds note
  updated to point to it.
- `kanban/bv` has about 70 such reads, most guarded by an index check the compiler can't see.
  Each used as a `T` gets `as T` (or `??` where a default is right); none gets an invented
  default.
- Tests on js, erlang and rust: the bind check, the compile errors (one source per case), a
  `List[T?]` read, and `#{}` of a null.

Found while blocked: the type checker takes `List.at`'s result as its element type, so the bind
passes compile checks and `as_check` (`src/as_check.js` `descFor`) adds no run-time check, the
types looking the same. In a class instance the same bind fails `as Integer: got null`.

