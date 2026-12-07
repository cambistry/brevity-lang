---
created: 2026-12-07
---
# Erlang and rust: a subscribed function's reads through held instances don't propagate

Found on `fix-reactive-reads-through-instances-lose-subscriptions`, whose test
(`__tests__/classes/instance_subscriptions.test.js`, on its branch) needs this on erlang and rust.

A class instance subscribes to its own function, which reads another actor through an instance it
holds. A change to that actor should reach the subscriber; js does it. With pauses between steps
(so it isn't timing):

```brevity
Subj = *() -> {
  @v *Integer = 0
  @get = { @v }
  @put! = (n Integer) -> { @v <- n }
}
Via = *(s Subj) -> {
  @read = { s.get() }
}
W = *(s Subj) -> {
  via = Via(s)
  @seen *Integer = 0
  @heard = { via.read() }
  sub @heard, (n Integer) -> { @seen <- n }
}
s = Subj()
w = W(s)
@put! = (n Integer) -> { s.put!(n) }
@seen = { return w.seen }
```

`put!(5)`, then `seen`:

| shape | js | erlang | rust |
|---|---|---|---|
| `@heard = { via.read() }` | 5 | 5 | 0 |
| `vias *List[Via] = [Via(s)]`, `@heard = { List.map(vias) (v Via) -> { v.read() } }` | 5 | 0 | 0 |
| the same, the list appended to by a writer | 5 | 0 | 0 |

So erlang doesn't track a read inside a `List.map` lambda as the subscription's dependency, and
rust doesn't track a read through a held instance's function at all. (A `sub via.read, …`
straight on the held instance's function didn't deliver on either, either: check it too.)

Tests: the shapes above on js, erlang and rust, and the peer model of
`fix-reactive-reads-through-instances-lose-subscriptions` going green there.
