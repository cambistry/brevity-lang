---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/investigate-what-a-bind-or-destructure-evaluates-to
---
# Investigate: what a bind or destructure evaluates to

From review of `types-can-project-as-their-underlying-type-profile-or-single-type` (`d7a6e71b`).
The user (2026-12-05): "`x = 1` evaluates to 1, I would suppose, so `raw = ...label` would
evaluate to `raw`?"

Where it matters: a bind as the last line of a body or block, whose value is the body's.

```brevity
type Label(Text) {
  raw = (label) -> r = ...label       \ the ticket's own sketch: a function whose body is a bind
}
f = (n Integer) -> { m = n + 1 }      \ replies m's value? nothing? self?
v = if c { x = 1 } else { 2 }         \ the `if`'s value in the first branch
```

What's known: `notes/lineal-termination-implicit-return-2026-10-26.md` (old; check what
supersedes it) says a braced body "normalizes a trailing `Assign`/`Reply`" into its return
(`src/parser.js`, then around 3439–3461). Whether a trailing bind gives the bound value, and
whether that holds for a destructure (`a, b = …`, `x = ...v`), a typed bind, a cell write
(`n <- v`), a writer's body (which returns self) and a lambda, isn't written down anywhere found.

Find, on js, erlang and rust, what each of these evaluates to as a body's, a block's and a
lambda's last line, and whether the targets agree. Report a table in a note, with any
disagreement between targets, and a leaning for the rule (the bound value; or a bind is a
statement and has none, so a value-needing position refuses it). No change to the language
here: the rule is the user's to decide from the findings.

## Decision (the user, 2026-12-06)

Neither option as written. A bind evaluates to its left-hand side, everywhere it stands as an
expression, not only as an implicit tail reply:

```brevity
(m = n + 1)                     \ 5
a, :k = Object(n, k: n + 1)     \ (4, k: 5)
r = ...l                        \ whatever r is
c <- n                          \ the address of c
(c <- n)...                     \ silent-wrapped: not evaluated, and can't be assigned
```

"Think Ruby" (the user, 2026-12-06): a body's value is its last expression, always, a writer's
included. So a writer whose body ends on `c <- n` replies `&c`, and one ending on `m = n + 1`
replies 5: a writer's reply is self only when its body ends on `self`.
