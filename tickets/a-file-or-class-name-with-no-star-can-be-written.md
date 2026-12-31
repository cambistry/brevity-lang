---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-file-or-class-name-with-no-star-can-be-written
---
# Fix: a file's or a class's name with no `*` can be written with `<-`

Problem: at file level and in a class body, a name declared with no `*` takes a write. It compiles
on js, erlang and rust; run on js, the write takes (2026-12-29, `main` fa0ef06b6).

```brevity
i Integer = 5
@show = () -> i
@go! = () -> { i <- 6 }      \ compiles; `show` then replies 6
```

The same for:

- a name with no type (`i = 5`);
- a class's name (`C = () -> *{ i Integer = 5 … }`), written by its own function;
- a name holding an actor: `b Box = Box(0, 0)`, then `b <- Box(1, 1)`, puts another Box in `b`.

A function's own local is refused, as it should be ("Cannot set 'i' — only 'ref' variables and actor
references support '<-'"), and so is granting one (`put!(*i)`: "'i' is not a ref cell").

Expect: `<-` to a name with no `*` is a compile error at file level and in a class body too, on every
target. A name holding an actor (`b Box = …`) keeps its one meaning: `b <- v` is the actor's own
`set`, refused where it has none or where its `set` doesn't take `v`.

First, find what relies on it: the tests, `kanban/bv` and the docs' examples that write an unstarred
name, each given its `*`.

An actor's params are their own ticket, `an-actor-s-param-is-settable-with-or-without-its-star`.

## Done (2026-12-30)

On `t/a-write-is-allowed-or-refused-alike-wherever-it-is` (ce3c0f382).

1. **Refused as it compiles** (src/validate.js `refuseNonCellSets`): a file's or a class's own
   name with no `*` is bound as one of its cells (`kind: 'cell'`, its declaration `isRef: false`),
   which let `<-` through. A write to one is refused, naming whose cell it is, in the wording
   src/outer_reads.js gives an enclosing actor's: `Cannot set 'i' — it's a cell of this file that
   isn't '*', so it can't be set` (`of 'C'` for a class's). Typed or not, every target alike.
2. **A name holding an actor keeps its one meaning:** `lowerPointerWrites` collected a held actor
   (`b = Box(0)`, `b Box = …`) per body only, so a file's or a class's `b` reached its functions as
   a plain name, and `b <- Box(1, 1)` stored another Box. Each actor's names holding one, with no
   `*`, now reach every body (`held`): `b <- v` is its `set`, refused where its class has none
   (`'b' names a Box, which has no 'set', …`). A body can't rebind the name (refused already), so
   nothing hides it.
3. **What relied on it:** `destructure/file_level.test.js` wrote its file-level `a`: given its `*`
   (`a *Integer, n Integer = f(1)`, `f` replying two positionals: a starred name beside a named item
   fails to parse, filed as `fix-a-starred-name-beside-a-named-item-in-a-destructure-fails` in
   Exterminate). `kanban/bv` builds unchanged; the docs' examples are in the suite.
4. Tests: `front/classes/outer_writes` (the file's, typed and not; a class's own; a held Box with
   no `set`); `__tests__/classes/held_actor_set.test.js`, every target (a file's `b Box`, written,
   is its `set`).

### Probed

| Shape | before (`main` 748ed2e87) | with it |
|---|---|---|
| `i Integer = 5`, `@go! = () -> { i <- 6 }` | compiles | `Cannot set 'i' — it's a cell of this file that isn't '*', …` |
| `i = 5`, the same | compiles | the same |
| `C = () -> *{ i Integer = 5; @go! = () -> { i <- 6 } }` | compiles | `… a cell of 'C' …` |
| `b Box = Box(0, 0)`, `b <- Box(1, 1)`, no `set` | compiles (stores, the ticket's) | `'b' names a Box, which has no 'set', …` |
| `b Box = Box(0)`, `b <- 3`, with `set` | compiles (not run) | its `set`: `b.get()` replies 3, every target |
| `c *Integer = 1`, `c <- 2` | compiles | compiles |
| `kanban/bv`, js | builds | builds |
| front 5997, js 5103 | | pass |
