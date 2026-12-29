---
created: 2026-12-28
---
# Fix: an enclosing actor's function as a value, in a class, is addressed as the class's

From the review of `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`
(2026-12-28), on `main` too.

Problem:

```brevity
double = (n Integer) -> n * 2
take = (v Anything, k: Anything) -> v
apply = (h (Integer) -> (Integer), n Integer) -> h(n)
B = () -> *{
  @asValue = {
    f = &double
    return f
  }
  @fnOut = { return take(&double, k: 0) }
  @typedArg = { return apply(&double, 4) }
}
```

From an instance of `B`, sent through the file:

| op | js | erlang | rust |
|---|---|---|---|
| `asValue` | error | `#<:~B:1:~double>`, fn sig | the same |
| `fnOut` | error | `#<:~B:1:~double>`, fn sig | the same |
| `typedArg` | error | error | error |

js has no value for it at all (`genExpr`'s `FnRef` branch knows only the actor's own functions and
its lambdas), and a call of it back fails on every target.

Expect: `double` is the file's, and `B` has none, so its address as a value is the file's
(`#<:~double>`, notes/addresses-are-rooted-at-the-file-2026-12-19.md), and a call of it calls the
file's function.

Tests: each op on every target, replying `#<:~double>` and `8`.

## Closed (2026-12-29)

Merged into `a-class-can-t-use-the-file-s-function-as-a-value`.
