---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-class-s-subscription-to-its-own-function
---
# Rust: a class's subscription to its own function

Split from `erlang-and-rust-reactive-reads-through-held-instances-don-t-propagate` (its rust half),
which waits on this, as does `fix-reactive-reads-through-instances-lose-subscriptions`.

Rust has no function subscription inside a class. A class's `sub @heard, …` on its own function
compiles to nothing: src/codegen/rust/statements.js makes `childSubscribeSlots` only for a
subscribe to the class's own cell (`rustOwnClassCell`); any other falls through and is dropped
silently, against "no silent acceptance".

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

`put!(5)`, then `seen`: 5 on js and erlang, 0 on rust. Also through a list (`vias *List[Via]`,
`@heard = { List.map(vias) (v Via) -> { v.read() } }`), appended to by a writer or not, and
`sub via.read, …` straight on the held instance's function.

## Why it's a port

Rust's instances live in one `Actor` and are called directly (`child_<cls>_dispatch_at`), so
`bv_sub_read` (a read made a `$sub`, only for a `to` not starting `:`) never sees them. In-process
reactivity is static: a cell write republishes the function subscriptions the compiler knows read
it (`__own` slots, `__inst:<at>` subscribers, `inproc_cell_subs`). A read through a held
instance's function (`via.read()` → `s.get()` → Subj's `@v`) is in no table.

Wanted: a class's function subscription, evaluated with `bv_ans` set; a read through a held
instance while it's answered subscribes to it (`child_dispatch(…, "$sub <op>", …)` already exists
for `sub c.a`), a dependency that republishes the subscription when it publishes, ended when an
evaluation stops making it. A dynamic dependency graph for in-process instances, beside the
static cell tables: it wants a design pass before the code.

Tests: `__tests__/classes/instance_reactive_reads.test.js` (on
`t/erlang-and-rust-reactive-reads-through-held-instances-don-t-propagate`, green on js and
erlang) going green on rust, and the peer model of
`fix-reactive-reads-through-instances-lose-subscriptions`.
