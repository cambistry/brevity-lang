---
created: 2026-12-29
---
# Fix: erlang and rust: a function value forwarded through a lambda's `Anything` slots goes out as Text

From the fourth review of `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`
(its step 3). The same on `main` (65bd5e8d3) and that branch.

```brevity
both = (x Anything) -> { return x, k: x }
one = (n Integer) -> n
@g1 = {
  l = (b Anything) -> { return ...both(b) }
  return ...l(&one)
}
```

| Target | `g1` replies |
|---|---|
| js | `re: ['#<:~one>', { k: '#<:~one>' }]`, `ty` the function signature in each slot (right) |
| erlang, rust | the same `re`, `ty: ['Text', { k: 'Text' }]` |

Expect: each slot tagged by the function's signature, `["%f", { args: ['Integer'], re: ['Integer'], writes: false }]`,
on every target, with a runtime test on each.

## Closed (2026-12-29)

Merged into `erlang-doesn-t-read-a-function-value-s-own-type`, `rust-doesn-t-read-a-function-value-s-own-type`.
