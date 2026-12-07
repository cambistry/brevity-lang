---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/commit/b18d50f724b9c538db4a4407325126695aa36083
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

## Decision (2026-12-06, the user)

1. **`c <- n` evaluates to `&c`,** the cell's address, and an address of a cell resolves to its
   value, read through the right receiver: "it can evaluate to the assignment, but this is an
   indirect effect". So `(a <- 4) + 1` is 5 (the address read as its value), and a body ending on
   `c <- n` replies `&c`: on the wire the address, tagged `&Integer`, which the caller reads live,
   as a cell granted to a `&` param is (`granted-entries-2026-12-01.md`).
2. **A `<-` statement evaluates to the container it set,** wherever it stands, "regardless of
   logic, loops or whatever"; never the self of the scope it's called from. Read: a writer's reply
   is its last expression, as any body's. One ending on `c <- n` replies `&c`; one ending on a loop,
   an `if` statement or a call with no reply replies nothing (`re: []`), as a bare `return` in it
   does; it replies self only when it ends on `self`.

## Progress

**Done** on `t/a-bind-evaluates-to-its-left-hand-side` (WIP commit 534038e1): a body, a lambda, a
private function and an `if` branch ending on a bind give the bound value (`src/bind_values.js`,
run after `settleSilentDecls`); a destructure replies its names (`a, :k = …` replies `a, k: k`);
`r = ...l` gives r; `(m = n + 1) * 2` (a `BindExpr`, hoisted by `settleWrites`); `-> m = n + 1`
and `(n) -> m = n + 1`; rust types an `if` from a braced branch's value (`src/type_infer.js`).
`__tests__/functions/bind_value.test.js` green on js, erlang, rust; the js project green.
Not built (the note's open points): `x = y = 1` and `if m = f()` stay parse errors.
Writers untouched: a `!` function still replies self, and skips the bind pass.

**Next:** the writer rule in `src/writer_body.js` (`settleTail`, `settleWriterBody`) and its
callers (`src/effects.js` `yields`), the bind pass for `!` functions and `=>` slots (drop the
`skip`), then the tests that expected self.

## Rejected 2026-12-06

Decision 2 was misread. "A `<-` … never the self of the scope it's called from" is what `c <- n`
*evaluates to* (the cell set, `&c`), not what a writer replies. The user: "That is a far cry from
gutting our bang conventions." A `!` function replies as it did before this ticket (self), whatever
its last line: `@bump! = (n) -> { c <- n }`, `@set! = (n) -> { c <- n; m = n + 1 }` and
`@chain! = (n) -> { c <- n; self }` all reply self.

Keep: a bind evaluates to its left-hand side; a non-writer body, lambda or `if` branch ending on
a bind gives the bound value; `(m = n + 1) * 2`; `-> m = n + 1`; `c <- n` as an expression is `&c`
(`(a <- 4) + 1` is 5).

Fix on this branch: restore the writer reply convention (`src/writer_body.js`, its callers) and
the tests that changed only for it (the writer replies in `__tests__/` and `kanban/bv/__tests__/`
go back to `#<:>`, `ty: ['*']`); `notes/what-a-bind-evaluates-to-2026-12-06.md` says so, its
"A writer too" and writer defaults dropped. Recheck `what-a-write-to-a-part-or-another-actor-evaluates-to`:
its questions stand for `<-` as an expression, not for writer replies.

Answered by b18d50f7 (a-bind-evaluates-to-its-left-hand-side).
