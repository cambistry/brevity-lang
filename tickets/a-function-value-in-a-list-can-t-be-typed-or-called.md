---
created: 2026-12-09
---
# A function value in a List can't be typed or called

Found probing `a-lambda-given-to-an-instance-other-than-as-a-call-s-arg` (2026-12-09). On `main`
(795d48d2).

```brevity
@viaList = (fs List(() -> (Integer))) -> { return fs[0]() }
@listed = { return @viaList([() -> 5]) }
```

Neither parses: `List(() -> (Integer))` ("Expected RPAREN, got LPAREN"), and `fs[0]()` with the
param typed `List(Function)` ("Expected RBRACE, got LPAREN"). No test has a List of function
values. Want: the List's type written with its items' signature, and an item called where it's
read; if one of these isn't a form, say which and how it's written.

Done when: the shape (or its settled form) replies `5` on every target, also passed to an
instance (its items crossing in, `bv_fn_down` and its js and rust kin, already reach a List's).
