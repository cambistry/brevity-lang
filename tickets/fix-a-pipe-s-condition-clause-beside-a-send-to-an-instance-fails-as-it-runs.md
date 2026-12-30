---
created: 2026-12-29
---
# Fix: a pipe's condition clause beside a clause sending to an instance fails as it runs

Problem: on js and erlang (main at a2e511fa6 and before), each call replies `ex: 'error'`, the
condition true or false. Without the condition clause, or with an Integer's `y + 1` beside it,
it's right.

```brevity
D = (n Integer) -> *{ @a = { return n } }
@named = (k Integer) -> {
  d D = D(k)
  r Integer = d |> ((k > 5) -> 0
    (y D) -> y.a())
  return r
}
```

`@named(3)` and `@named(9)` reply `ex: { named: 'error' }`. The condition clause's lowering
(src/clause_lists.js) copies the next clause's body under its decline, its head named
`__clause0_0`; the send there is the likely fault.

Expect: `@named(3)` replies 3, `@named(9)` replies 0, on every target.
