---
created: 2026-12-29
branch: t/fix-an-overload-added-to-a-typed-function-bind-fails
---
# Fix: an overload added to a typed function bind fails: erlang doesn't build it, and js fails calling one whose first clause has a default

Found reviewing `a-typed-bind-of-a-function-refuses-one-with-a-param-it-can-do-without` (2026-12-29).

Problem:

```brevity
@plain = {
  f () -> (Integer) = () -> 1
  f << (x Text) -> 2
  return f()
}
@withDefault = {
  f () -> (Integer) = (x Integer = 1) -> x
  f << (x Text) -> 2
  return f()
}
```

| Shape | `main` (278a7effa) js / erlang | `t/the-compiler-refuses-what-doesn-t-fit` (b972fe3a5) js / erlang |
|---|---|---|
| `@plain` | `1` / doesn't build ("syntax error", `brevity_actor_1.erl:117`) | the same |
| `@withDefault` | refused ("function signature mismatch") | `ex: error` / doesn't build |
| untyped, `f = (x Integer = 1) -> x; f << (x Text) -> 2; f()` | `1` / `1` | `1` / `1` |

The untyped bind's overload runs; a typed bind's doesn't build on erlang, and on js its default isn't
given when the call leaves it out. Rust not probed.

Expect: `@plain` and `@withDefault` reply `re: 1, ty: 'Integer'` on every target, as the untyped bind
does. A runtime test of each, every target.
