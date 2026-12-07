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

## Findings (2026-12-07)

- Erlang, done on the branch (33032fd7): a call on a `List.map` item (the one-param lambda
  `(v) -> { v.m() }` shortcut, src/codegen/erlang/expressions.js) sent a raw `bv_dispatch` and
  awaited it, so it was never a dependency: it goes through `bv_child_call_` as any instance call
  does. And a `sub` handler's last line (an `if`, an `over`) was parsed as an ImplicitReturn and
  dropped by `genLocals` (src/codegen/erlang/statements.js): it runs as a statement. Test:
  `__tests__/classes/instance_reactive_reads.test.js`, green on js and erlang.
- Rust: instances live in one `Actor` and are called directly (`child_<cls>_dispatch_at`), so
  `bv_sub_read` (which turns a read into a `$sub`, only for a `to` not starting `:`) never sees
  them. In-process reactivity is static: a cell write republishes the function subscriptions the
  compiler knows read it (`__own` slots, `__inst:<at>` subscribers, `inproc_cell_subs`). A read
  through a held instance's function (`via.read()` → `s.get()` → Subj's `@v`) is in no table.
  Wanted: while a subscription is answered (`bv_ans`), a read through a held instance subscribes
  to it (`child_dispatch(…, "$sub <op>", …)` already exists for `sub c.a`), the subscription's
  dependency, republishing it when that publishes, and ended when an evaluation stops making it.

## Blocked

A scope question for the user. Rust has no function subscription inside a class at all: a
class's `sub @heard, …` on its own function compiles to nothing (src/codegen/rust/statements.js
makes `childSubscribeSlots` only for a subscribe to the class's own cell, `rustOwnClassCell`;
any other falls through and is dropped silently, against "no silent acceptance"). So the rust
half isn't a missing dependency but a port: function subscriptions in a class, evaluated with
`bv_ans` set, their reads through held instances (`child_<cls>_dispatch_at`) made dependencies
that republish them, ended when an evaluation stops making them.

- (a) Port it here, as this ticket's rust half. Large: a dynamic dependency graph for rust's
  in-process instances, beside its static cell tables.
- (b) Split it into its own ticket (rust: a class's subscription to its own function), this
  one and `fix-reactive-reads-through-instances-lose-subscriptions` waiting on it.

Leaning (b): the erlang half is done and reviewable apart, and the port deserves its own design
pass. Either way, the silent drop should become a compile error until it's supported.

Done (branch, 33032fd7): erlang, both gaps (Findings). Test
`__tests__/classes/instance_reactive_reads.test.js`, green on js and erlang, red on rust.
Next: per the answer.
