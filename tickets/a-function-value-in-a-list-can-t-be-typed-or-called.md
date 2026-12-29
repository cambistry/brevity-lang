---
created: 2026-12-09
---
# A function value in a List should be able to be typed and called

Found probing `a-lambda-given-to-an-instance-other-than-as-a-call-s-arg` (2026-12-09). On `main`
(795d48d2).

Today:

```brevity
@viaList = (fs List(() -> (Integer))) -> { return fs[0]() }
@listed = { return @viaList([() -> 5]) }
```

Neither parses: `List(() -> (Integer))` ("Expected RPAREN, got LPAREN"), and `fs[0]()` with the
param typed `List(Function)` ("Expected RBRACE, got LPAREN"). No test has a List of function values.

Expect: the List's type can be written with its items' signature, and an item called where it's
read; if one of these isn't a form, say which and how it's written.

Done when: the shape (or its settled form) replies `5` on every target, also passed to an
instance (its items crossing in, `bv_fn_down` and its js and rust kin, already reach a List's).

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). The type is written `List[() -> (Integer)]`, and an item, which may be missing, is called through a guarded name: `f = List.first(fs)`, then `if (f != null) f() else 0`. That replies `5` on js, erlang and rust, and likewise given to an instance. `fs[0]()` is not a form; calling an element in place is `lists-of-functions-as-runtime-values`'s question, in Hopper.
