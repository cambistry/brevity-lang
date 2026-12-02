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
