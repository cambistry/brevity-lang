---
created: 2026-12-29
---
# Fix: a place for one value takes several, or none

Problem: each of these compiles, and should be refused.

```brevity
@spread = (xs List[Integer]) -> { return ...xs }    \ js, erlang: an error as it runs; rust: re: [1, 2]
@tuple = { x Anything = (1, 2); return v: x }       \ js drops the 2; erlang, rust: an error as it runs
f = (c Boolean) -> { if (c) { return 5 } }
@element = (c Boolean) -> { return [f(c)] }         \ given false, an error as it runs
```

## Expect

1. **A lone List spread as a reply is refused as `return 1, ...xs` is:** "'...xs' spreads a List, whose
   length is known only as it runs: a tuple spreads". It's the last caller of erlang's `erlSlotTag`
   (src/codegen/erlang/statements.js `genTyBody`), which goes with it.
2. **A tuple of several values written out into a bind of one is refused as a call's is** ("… replies
   2 values, and a bind takes one. Take them apart: 'a, b = …'"), by the value's count, one message
   for both. `...t = (1, 2)` still takes it whole.
3. **A call that may reply `()` is refused wherever a value is needed,** a List's element included, as
   `x = f(c)` is. As a call's arg it is refused already, but for "several values": say it may reply
   none.

Tests: a `front` test of each.

## Merged from

- `a-reply-s-lone-list-spread-compiles-and-the-targets-disagree`
- `a-tuple-written-out-of-several-values-bound-to-a-bind-of-one-is-refused`
- `a-call-that-may-reply-empty-is-refused-as-a-list-s-element`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
