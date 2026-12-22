---
created: 2026-12-19
blocked: paused
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse
---
# An actor literal after an arrow in a local function, an arg, a return or an if doesn't parse

Follow-up of `a-constructor-is-a-function-returning-an-actor` (accepted 2026-12-19,
`notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md`: "anything that returns a
new actor is one"). That branch parses `(params) -> *{ … }` where a constructor is bound by name
(`C =`, `@C =`, `C <<`, `new =`, a `^` layer, a file's header) and a block body ending in the
literal. Elsewhere it's a parse error, on `main` and that branch alike:

```brevity
@go = (k Integer) -> {
  mk = (n Integer) -> *{ @get = { n + k } }        \ "Unexpected token in expression: STAR"
  return mk(1).get() + mk(2).get()
}
use0 = (m (Integer) -> *{ get () -> (Integer) }) -> m(4).get()
@go2 = { use0((n Integer) -> *{ @get = { n } }) }  \ a lambda arg
F = (n Integer) -> {
  start = n * 2
  return *{ @get = { start } }                     \ a block body returning one
}
G = (b Boolean) -> { if (b) *{ @get = { 1 } } else *{ @get = { 2 } } }
```

A local constructor in a class's function fails the same.

## Want

- Each shape above parses and builds a new actor per evaluation, reading the call's params and
  locals (`go` replies `5`; `go2` `4`; `F(5).get()` `10`; `G(true).get()` `1`), a runtime test on
  every target.
- A decision from the user, asked before building: whether an actor literal is a value anywhere
  an expression stands (`a = *{ … }` in a body, a new actor each time it's evaluated), and so
  what a local one is (a class, with its family checks, or an unnamed actor).

## Blocked

**Question (central design, asked before building; 2026-12-21):** is an actor literal a value
anywhere an expression stands, and what is a local one?

The note (`a-constructor-is-a-function-returning-an-actor-2026-12-19.md`) says "anything that
returns a new actor is one [a constructor]: a class", and "`port` and `*` each make something,
after `->` or anywhere an expression stands". The leaning reads that literally:

- **Anywhere an expression stands:** `a = *{ … }` in a body, an arg, a `return`, an `if` branch,
  each evaluation a new actor, closing over the call's params and locals.
- **A function answering one is a class wherever it's bound,** a local `mk = (n Integer) -> *{ … }`
  and a lambda arg included, with the family checks (`k mk`, `mk::x`) scoped to where it's visible.
- **A bare literal not returned from a function** (`a = *{ … }` in a body, `G`'s `if` branches) is
  an unnamed actor of its interface, not a class: no family to check.

Nothing is built. Next, once answered: a worktree from `main`; parse `*{` as a primary expression,
then a new actor per evaluation on js, erlang and rust, with the ticket's runtime test.

## Decision

2026-12-22, with the user:

1. **An actor literal is a value anywhere an expression stands:** after `->`, a body's value, a
   `return`, an arg, an `if` branch, a bind (`a = *{ … }` in a body). Each evaluation makes a new
   actor, closing over the call's params and locals. Only a file-level `S = *{ … }` is a
   singleton (evaluated once).
2. **(a) The literal is an actor, never a class:** nothing can call it to make another. Its type
   is its interface.
3. **(b) A function answering a new actor is a class, wherever it's bound** (`mk` local, `F`'s
   block body returning one, `G` returning one of two: its instance type the union of what its
   paths return, as notes/an-actor-is-an-addressed-tuple-2026-12-21.md has a class's). The family
   checks (`k mk`) hold where the name is in scope. A constructor given as an arg has no name: no
   family check, its instances checked by interface.
4. **A body's cell the literal reads is read live,** as a lambda's is: in `F = (n Integer) -> { c
   *Integer = n; a = *{ @get = { c } }; c <- 99; return a }`, `F(5).get()` is 99. The cell lives as
   long as the actor holding it. A write to it from inside the actor is a write (a function writing
   a cell not its own writes, 2026-12-21).

Into a note before it closes (the 12-19 constructor note's open "anywhere" made concrete).

## Done

- `*{ … }` / `actor { … }` parses as a primary wherever an expression stands, a call's receiver
  included (`*{ … }.get()`); a `*` before `{` is never a product (`if (b) *{ … }`).
- The parser declares its members as a class of no writable name (`Lit__N`, `literal`), in the
  actor body it's written in. src/names.js resolves its body where it's written; what it reads of
  the function around it (params, locals, a lambda's params, at any depth of literals) are its
  captures. Once typed, src/actor_literals.js makes each capture a param of that class, typed as
  the typer found it, and the literal that class's construction: a new actor per evaluation.
  Classes declared in a literal resolve in its scope too.
- Two erlang gaps `main` has for named classes too, fixed: a call on a local function's reply
  (`mk(1).get()`, `mk = (n) -> C(n, k)`) took the packed reply as the pid; a call on a union of
  the file's own classes (`if (b) A() else B()`) went out as a remote send.
- Decision 4 (a body's cell read live) isn't built: refused by name, filed as
  `an-actor-literal-reads-a-body-s-cell-live`. Decision 3's family checks on a local constructor:
  `a-local-constructor-is-a-class-for-the-family-checks`. A constructor given as an arg
  (`use0((n Integer) -> *{ … })`, the ticket's `go2`) fails as any function value given for an
  `Actor` or constructor-profile param does on `main` (`$new` sent to it):
  `a-constructor-given-as-an-arg-is-called-as-the-function-it-is`; the arg case tested is a
  literal given directly (`use0(*{ … })`).
- Note: `notes/an-actor-literal-is-a-value-anywhere-2026-12-22.md`.
- Test: `classes/actor_literal_value.test.js`.

### Probed

| Shape | main (js / erlang / rust) | branch js | branch erlang | branch rust |
|---|---|---|---|---|
| local fn `mk = (n) -> *{ n + k }`, `mk(1).get() + mk(2).get()` | parse error | 5 | 5 | 5 |
| literal as an arg, `use0(*{ … k })` | parse error | 4 | 4 | 4 |
| block body `return *{ … start }`, `F(5)` | parse error | 10 | 10 | 10 |
| `if (b) *{ … } else *{ … }`, both paths | parse error | 1, 2 | 1, 2 | 1, 2 |
| bound in a body, two evaluations each with a cell | parse error | 21 (apart) | 21 | 21 |
| bound, two handlers, `return a.get(), a.tag()` | parse error | `[7,'t']` | same | same |
| class declared in a literal reading a capture; literal in a literal's handler | parse error | 82 | 82 | 82 |
| local constructor in a class's handler (`seed`, `n`, `m`) | parse error | 111 | 111 | 111 |
| literal reading a file cell | parse error | 3 | 3 | 3 |
| guard `if (b) { return *{ … }.get() }` | parse error | 1 | 1 | 1 |
| typed bind `a Actor = *{ … }` | parse error | 6 | 6 | 6 |
| named reply `@pair = { return lo: k, hi: k + 1 }` | parse error | `{lo,hi}` tagged | same | same |
| a function's whole value `{ *{ … }.get() }` | parse error | 8 | 8 | 8 |
| in a loop body, a capture per iteration | parse error | 6 | 6 | 6 |
| lambda to `over` answering literals, then `.get()` each | parse error | `[10,20]`, each tagged | same | same |
| body cell read by a literal | parse error | refused | refused | refused |
| a literal called, `*{ … }()`, and through a name, `a()` | parse error | refused | refused | refused |
| a constructor lambda given as an arg (`go2` as written) | parse error | `$new` to the lambda | — | — |
| named class from a local fn, `.get()` (no literal) | 2 / error / 2 | 2 | 2 | 2 |
| `if (b) A() else B()`, `.get()` (no literal) | 1 / sends out / 1 | 1 | 1 | 1 |
| instance made in a handler, replied out, called | error / — / 0 | same | — | same: filed |

Not probed: a call on the reply of a function-typed param that answers an instance (`f(1).get()`, erlang's local-call fix keys on a local function); the deferred path (`~>`) on a literal's handler; the browser beyond the test file
(passes).

## Blocked

Waits only on its readying run: disk is at 3.2 GiB free, under the 5 GB the full suite needs
the user's OK for (memory/testing.md). The work is done, committed on `t/an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse` (8a0694043),
self-reviewed, its Probed table above; js full project green (10006), the new test green on js,
erlang, rust and browser. Next: with the OK (or space freed), resume the worktree and run
`node kanban/review.mjs <slug> --test "npm run test"`.
