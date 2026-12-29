---
created: 2026-12-28
---
# Fix: a local lambda's call passed as an arg is not its value

Met building `the-board-keeps-front-matter-fields-it-doesn-t-know` (kanban/bv/model/tickets.bv,
`head`).

Problem: a lambda bound in a function, its call passed straight to `List.index_of` or
`List.contains`, doesn't match a value that equals it; bound to a name first, it does. Compared
with `==`, or replied, it's right.

```brevity
keys = ["a", "b"]
@bound = (l Text) -> {
  keyOf = (x Text) -> Text.before(x, ":")
  k = keyOf(l)
  at Integer = List.index_of(keys, k)
  return at
}
@direct = (l Text) -> {
  keyOf = (x Text) -> Text.before(x, ":")
  at Integer = List.index_of(keys, keyOf(l))
  return at
}
```

With `l` = `"b: 1"`, today (`direct`, `List.contains` and the `: Text` row are wrong):

| Op | js | erlang | rust |
|---|---|---|---|
| `bound` | 1 | 1 | not run |
| `direct` (`List.index_of`) | -1 | -1 | not run |
| `List.contains(keys, keyOf(l))` | false | false | not run |
| `keyOf(l) == "b"` | true | true | not run |
| a `: Text` return on the lambda | -1 | -1 | not run |

Expect: each replies as `bound` does: `1` from `List.index_of`, `true` from `List.contains`.

The fault is the same on both targets run: the value the call passes is decided in the front end,
not by either codegen. Find what the call lowers to as an arg of a core function (likely its reply
tuple, or a value with its tag, where the core function wants the bare value), and fix it there.

Done when: each row above is a runtime test on every target, replying as `bound` does.

## Closed (2026-12-29)

A duplicate, folded into `a-local-function-s-call-as-a-stdlib-arg-isn-t-its-value`, its details with it.
