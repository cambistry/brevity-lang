---
created: 2026-12-29
---
# The one-value refusals should be tested in each place they reach

Left by the review of `a-call-that-may-reply-none-or-a-list-spread-not-of-a-name-compiles-where-one-value-is-wanted`
(2026-12-29), on `t/the-compiler-refuses-what-doesn-t-fit` (b972fe3a5).

Today: these are refused there, and no test holds them:

```brevity
f = (c Boolean) -> { if (c) { return 5 } }
n *Integer = 0
term T(xs: List[Integer], m: Map[Text, Integer])
@interp = (c Boolean) -> { return "v #{f(c)}" }               \ may reply no value
@own! = (c Boolean) -> { n <- f(c) }                          \ may reply no value (the ticket names it)
@mapSpread = { t = T(xs: [1], m: Map()); return ...t.m }      \ spreads a Map
```

And `return ...(if (c) xs else [3])` is refused naming `'...xs'`, one of its branches, not the `if`
as written.

Expect:

1. A `front` test of each of the three refusals, in
   `__tests__/front/core_types/one_value_places.front.test.js`.
2. A spread of an `if` is refused naming the spread as written (`'...if (c) xs else [3]'`, or as
   `shownExpr` shows an `if`).
