# What a bind evaluates to — 2026-12-06

Findings and decision for the user's question (2026-12-05, ticket
`investigate-what-a-bind-or-destructure-evaluates-to`): "`x = 1` evaluates to 1, I would suppose,
so `raw = ...label` would evaluate to `raw`?" No rule is written down. The one remark found is in
`implicit-return-refinements-2026-04-14.md` (6): "assignment expressions evaluate (Ruby-style)",
made in passing about `@x = 1`. What the compiler does follows; the rule is the user's to decide.

## Found

Each form as the last line of a braced handler body, of a private function's body (its reply
used by a caller), and of an `if` branch whose value is bound (`v = if n > 0 { … } else { 0 }`).
`n` is 4, so the bound value is 5. Run on js, erlang and rust.

| Last line | Handler body | `if` branch, its value used |
|---|---|---|
| `m = n + 1` | no value (`re: []`), all three | 5 on js, erlang; rust doesn't build |
| `m Integer = n + 1` | no value, all three | 5 on js, erlang; rust doesn't build |
| `a, :k = Object(n, k: n + 1)` | no value, all three | js `null`, erlang 5; rust doesn't build |
| `:k = (k: n + 1)` | no value, all three | (not run) |
| `r = ...l` (`l` a `Label(Text)`) | no value, all three | js `null`, erlang a fault; rust doesn't build |
| `c <- n` (a writer, `!`) | self (`#<:>`), all three | `null` on js, erlang; rust doesn't build |
| `m = n + 1` after `c <- n` (a writer) | self, all three | — |

- **A private function** `g = (n Integer) -> { m = n + 1 }` replies nothing on all three, so
  its caller's `r = g(n)` faults: "'r': the destructure got 0 values for 1".
- **A lambda's unbraced body** can't be a bind: `(n Integer) -> m = n + 1`, `-> m Integer = …`
  and `(l Label) -> r = ...l` are parse errors ("Expected a line break or ';' after a
  statement"). `-> c <- n` parses, and a writer replies self. So the ticket's own sketch,
  `raw = (label) -> r = ...label`, doesn't parse.
- **rust:** every `if` branch ending in a bind or a cell write, with the `if`'s value used, gives
  Rust that doesn't type-check (E0308, mismatched types).
- Met on the way, filed: `a, b = (n + 0, 2)`, `a, :k = (n, k: 1)` and `a, b = n, n` don't parse
  (`a-destructure-of-an-object-led-by-a-name-doesn-t-parse`); the probe used `Object(…)`.

So the targets agree where a bind ends a body (no value; a writer's self), and disagree, or don't
build, where it ends a branch whose value is used.

## Options

1. **A bind is a statement and has no value.** A position that needs one (an `if` branch whose
   value is used, a function body whose reply is used) refuses a bind as its last line at compile
   time: "a bind has no value: end with its name". It matches every target's body today, and
   leaves no value to define for a destructure (which of its names?), a spread, or a cell write.
2. **A bind evaluates to its bound value** (Ruby, the 2026-04-14 remark, the user's guess).
   `m = n + 1` is 5 everywhere: a body ending on one replies it. It has to say what a destructure
   gives (the whole value taken, or its first name's), what `r = ...l` gives (the projection), and
   what `c <- n` gives, and it changes what every body ending in a bind replies today.

## Decision (the user, 2026-12-06)

Neither option as written: think Ruby. A bind evaluates to its left-hand side, everywhere it
stands as an expression, and a body's value is its last expression, always, a writer's aside.

```brevity
(m = n + 1)                     \ 5
a, :k = (n, k: n + 1)           \ (4, k: 5): the names bound, positional and named
r = ...l                        \ whatever r is
c <- n                          \ one-way: sent, not waited for
_ = c <- n                      \ the address of c, once the write is acked
c <-- n                         \ the same wait, spelled as the arrow
```

- **A body ending on a bind replies it:** a handler, a function, a lambda, an `if` branch whose
  value is used. `g = (n Integer) -> { m = n + 1 }` replies 5.
- **Not a writer.** A `!` function replies self, whatever its last line (the user, 2026-12-06:
  the bang conventions stand): `@bump! = (n) -> { c <- n }`, `@set! = (n) -> { c <- n; m = n + 1 }`
  and `@chain! = (n) -> { c <- n; self }` all reply self. `return v` returns v, as before.
- **`c <- n` as an expression is `&c`,** the cell it set, which resolves to c's value, read
  through the right receiver (the user, 2026-12-06: "it can evaluate to the assignment, but this
  is an indirect effect"): `(a <- 4) + 1` is 5. That is what `<-` evaluates to, not what a writer
  replies.
- **A bind is an expression:** it may stand where a value does (`(m = n + 1) * 2`), and an
  unbraced lambda's body may be one (`(n Integer) -> m = n + 1`).

## Open

- What a write to a part, an index or another actor's cell evaluates to as an expression
  (`what-a-write-to-a-part-or-another-actor-evaluates-to`).
- Where a bind may stand inside a larger expression without parens (`x = y = 1`; `if m = f()`).
- What a silent write as an `if` branch's or body's last line gives: the `if`'s value or the
  body's reply is then nothing, as for any silent call.
