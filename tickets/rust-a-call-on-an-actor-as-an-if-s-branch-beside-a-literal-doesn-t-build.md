---
created: 2026-12-08
---
# Rust: a call on an actor as an `if`'s branch beside a literal doesn't build

Found on `erlang-a-param-of-an-actor-or-null-receives-null`.

```brevity
@Box = *{ @who = { return "public" } }
bound = (b @Box) -> {
  t Text = if (true) b.who() else "x"
  return t
}
chained = (b @Box, n Integer) -> { return if (n == 0) "zero" else if (n == 1) b.who() else "many" }
@pub = (b @Box | null) -> { return if (b == null) "none" else b.who() }
@a = { return bound(@Box()) }
@b = { return chained(@Box(), 1) }
@viaPub = { return @pub(@Box()) }
```

Each, in a script of its own, fails cargo: `` `if` and `else` have incompatible types ``, the call's
branch a `Value` (`self.bv_held_send(…)`, unwrapped by nothing) and the literal's a `&str`. A
block branch ending in the call (`if true { u Text = "y"; b.who() } else { "x" }`) fails the same
way. Js and erlang reply `re: ['public']` for each. `maybeBox` in
`__tests__/classes/public_class.test.js` (`if (b == null) "none" else b.who()` in a private
function) builds and runs.

Want: the call's branch is its reply's one value, of the branch's type, as erlang's
`genIfBranch` reads it. Tests: the cases above on every target.
