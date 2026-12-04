---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/bff956df22edd591b487fb5f44eef6094efb0d60
---
# Fix: rust can't build an `if` whose branches are `null` and a value

Found fixing `a-call-given-as-a-construction-s-argument-gives-its-value`. An `if` used as a value,
one branch `null` and the other a Text, doesn't build on rust: "`if` and `else` have
incompatible types: expected `Value`, found `String`". js and erlang run it.

```brevity
f = (k Text) -> if k == "" { null } else { k }
@go = (k Text) {
  r Text | null = f(k)
  return r
}
```

Want: the branches of an `if` whose type is a union (here `Text | null`) built as one Rust type
(`Value`), on every target alike, with a test on all three. `kanban/bv/tickets.bv`'s
`TicketFile.field` is this shape.
