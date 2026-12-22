---
created: 2026-12-19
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
