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

## Blocked

Waits on a design answer. Nothing is built yet (the worktree `t/a-nullable-value-bound-to-a-non-null-type-is-unchecked` is empty).

Found: the type checker takes `List.at`'s (and `List.first`'s, `find`'s) result as its element
type, not `T | null`, so `v Integer = List.at(xs, k)` passes compile checks and `as_check`
(`src/as_check.js` `descFor`) adds no runtime check, the types looking the same. In a class
instance the same bind fails `as Integer: got null`.

Options:
1. **A runtime check on every target** (my leaning): a bind of a value that may be null to a
   non-null type checks it, as an instance's does; no source changes.
2. **A compile error**: `List.at` and the others give `T | null`, and a bind to `T` needs `??`
   or a `T?` type. `kanban/bv` has many `m Move = List.at(moves, i)` inside guarded loops; each
   would need a fallback.

Next: on an answer, write it here as a decision, then the change and a test on js, erlang, rust.
