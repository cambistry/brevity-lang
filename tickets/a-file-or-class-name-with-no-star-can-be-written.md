---
created: 2026-12-29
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
