---
created: 2026-11-30
commit: https://github.com/cambistry/brevity-lang/commit/60c21207d0f40a4f383a6b55a763d71b2f6efba3
---
# Fix: a typed bind from a local call in an inline lambda fails to build on rust

Found in `a-mechanism-for-getting-the-from-key-of-an-incoming-message`.

```brevity
who = () { return "w" }
@inLambda = {
  g = { y Text = who(); return y }
  z Text = g()
  return z
}
```

Today: rust fails to build (`mismatched types`). The lambda is compiled inline, and its typed
bind takes the call's reply without converting it: `let asraw1_y: String = { … self_send(…) …
}.one();` (a `Value`). js and erlang reply `w`.

Want: `@inLambda` replies `w` on every target, with a test.
