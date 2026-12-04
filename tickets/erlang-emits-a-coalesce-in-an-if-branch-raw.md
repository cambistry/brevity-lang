---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/b894d5d1507c006f23066f67cb142ad54b38141b
---
# Fix: erlang emits `??` in an `if` branch raw

An `if` used as a value whose branch holds `??` compiles to Erlang with `??` in it, which
Erlang reads as a macro call: "illegal macro call '?'?''". js and rust are fine. Seen on
`main` (2026-12-01):

```brevity
@r = (d Text | null) {
  b Text = if d == null { "n" } else { d ?? "x" }
  return b
}
```

`??` outside an `if` branch (`b Text = d ?? "x"`) compiles. Want: the branch's `??` compiled
as everywhere else, with a test on all three targets.
