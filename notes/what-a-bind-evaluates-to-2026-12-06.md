# What a bind evaluates to — 2026-12-06

Findings for the user's question (2026-12-05, ticket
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

## Leaning

Option 1. A body already treats a trailing bind as giving nothing, on every target, and a writer
gives self; a refusal where a value is needed turns today's quiet `null`, fault and failed
Rust build into one compile error. Ending with the name (`m = n + 1` then `m`, or `return m`)
says what's meant. Option 2's single-name case reads well, but each other form needs a rule of
its own.

## Open

- The rule: option 1 or 2 (the user's).
- Under option 1, whether a handler body ending on a bind should also be refused, or keep
  replying no value as a statement body does.
