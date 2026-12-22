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
