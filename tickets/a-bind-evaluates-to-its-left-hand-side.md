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

## Blocked

**Done** on `t/a-bind-evaluates-to-its-left-hand-side` (WIP commit 534038e1): a body, a lambda, a
private function and an `if` branch ending on a bind give the bound value (`src/bind_values.js`,
run after `settleSilentDecls`); a destructure replies its names (`a, :k = …` replies `a, k: k`);
`r = ...l` gives r; `(m = n + 1) * 2` (a `BindExpr`, hoisted by `settleWrites`); `-> m = n + 1`
and `(n) -> m = n + 1`; rust types an `if` from a braced branch's value (`src/type_infer.js`).
`__tests__/functions/bind_value.test.js` green on js, erlang, rust; the js project green.
Not built (the note's open points): `x = y = 1` and `if m = f()` stay parse errors.
Writers untouched: a `!` function still replies self, and skips the bind pass.

**Waiting on the user:**
1. **What `c <- n` evaluates to.** The decision says `&c`, the cell's address. 2026-11-03
   (`notes/mutation-suffix-2026-10-31.md`: "`<-` as a value yields the cell's new value") says
   its new value, and tests rely on it: `x Integer = (a <- 4) + 1` is 5, `return a <- 5` replies 5
   (`__tests__/functions/bang.test.js`). No form makes a cell's address a value today (`&c` on a
   cell is a compile error; an address goes out only as a granted arg).
   (a) `&c` everywhere: `(a <- 4) + 1` is a type error, `return a <- 5` replies `#<:a>` typed
   `&Integer`, a reply of a grant is new on all three targets.
   (b) the new value, as today; a writer ending on `c <- n` replies it.
   (c) `&c` only as a body's last line, the new value elsewhere.
   Leaning (b): one meaning for `<-` as a value, and the same one `c` read after it gives.
2. **A writer that ends on no value.** Read from the decision: a writer ending on a loop, an
   `if` statement or a call with no reply replies nothing (`re: []`), and so does a bare
   `return` in it (today, self for both). Confirm? It changes most of the 134 `#<:>` replies in 36
   test files, a writer's `ty: ['*']`, and a `=> self` slot's function then has to end on `self`.

**Next:** the writer rule in `src/writer_body.js` (`settleTail`, `settleWriterBody`) and its
callers (`src/effects.js` `yields`), the bind pass for `!` functions and `=>` slots (drop the
`skip`), then the tests that expected self.

RESPONSES

1. Yes, an address of a cell resolves to its underlying value with the correct receiver. So,
yes, it can evaluate to the assigment, but this is an indirect effect.

2. a set <- statement evaluates to the container it set. Regardless of logic, loops or whatever.
Certainly not `self` of the scope it is called from.
