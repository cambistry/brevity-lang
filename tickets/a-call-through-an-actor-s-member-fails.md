---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/f451e1f3bac8d8545bcc777df7f3ce77d53f18ab
---
# Fix: a call through an actor's member fails

Found in `a-subscript-works-inline-wherever-a-value-does`, which it blocks (`d.c["m"]`). On
`main`, every target replies `ex: { member: 'error' }`:

```brevity
C = *{ @n = () -> 7 }
D = *{ @c = C() }
@member = { d = D(); x Integer = d.c.n(); return x }
```

js generates `this.#childSend(this.#childSend(d__1, "c", …), "n", …)`: the inner send (the
member's value, the actor C) isn't awaited, so the outer one gets a promise. Erlang and rust fail
too (not yet looked at).

Want: a call (or an entry read, `d.c["k"]`) on the actor a member holds works on js, erlang and
rust, with a runtime test.
