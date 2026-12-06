---
created: 2026-12-06
---
# A bind evaluates to its left-hand side

Build of the decision in `notes/what-a-bind-evaluates-to-2026-12-06.md` (the user, 2026-12-06;
ticket `investigate-what-a-bind-or-destructure-evaluates-to`). Think Ruby: a body's value is its
last expression, always, and a bind's value is what it bound.

```brevity
n *Integer = 4
c *Integer = 0
l = Label("hi")

(m = n + 1)                     \ 5
a, :k = Object(n, k: n + 1)     \ (4, k: 5)
r = ...l                        \ "hi", r's value
c <- n                          \ &c, the address of c
(c <- n)...                     \ silent: no value
```

```brevity
g = (n Integer) -> { m = n + 1 }               \ replies 5 (today: nothing)
h = (n Integer) -> m = n + 1                   \ parses; replies 5 (today: a parse error)
v = if n > 0 { m = n + 1 } else { 0 }          \ 5 on every target (today: rust doesn't build)
@bump! = (n Integer) -> { c <- n }             \ replies &c (today: self)
@set! = (n Integer) -> { c <- n; m = n + 1 }   \ replies 5 (today: self)
@chain! = (n Integer) -> { c <- n; self }      \ replies self
```

Today, per the note's table: a body ending on a bind replies nothing, a writer replies self, and
an `if` branch ending on one gives 5, `null` or a fault on js and erlang and doesn't build on rust.

## Work

- Each form above, as a body's, a lambda's and an `if` branch's last line, on js, erlang and
  rust, replying what the decision says, typed (`ty`) as the bound value is.
- A bind as an expression where a value stands, in parens: `(m = n + 1) * 2`.
- A writer's reply is its last expression; find the tests and board code that rely on a writer
  replying self, and say in the ticket which changed.
- A silent write `(c <- n)...` can't be bound or replied: a compile error where its value is used.
- The note's open points (a bind without parens inside an expression; a silent write ending a
  body) settled with the user before they're built.
