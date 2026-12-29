---
created: 2026-12-28
---
# Fix: an actor's param is settable with or without its `*`

Found in `codegen-s-refusals-are-the-front-end-s`.

Problem: a function's param is set only when it's a ref (`(x *Integer) -> { x <- 1 }`); `(x Integer)
-> { x <- 1 }` is refused, as it should be. An actor's own params, a class's and the file header's,
are set on every target whether or not they carry `*`:

```brevity
C = (n Integer) -> *{
  @b! = { n <- 2 }
  @get = { return n }
}
```

On `main`, `get` after `b!` replies `re: 2` on js, erlang and rust. And the file header's `*` is
dropped where it's parsed: `*( ns: *List[Integer] ) -->` gives a param typed `List[Integer]` with no
`ref`, where a class's `(ns: *List[Integer])` keeps `ref: true`.

Expect: the header keeps the `*` it's written with, either way. The rest is not decided.

Decide: whether an actor's param without `*` is a cell (the `*` meaning nothing there), or a value,
refused by `<-` as a function's is (src/validate.js `refuseNonCellSets`, which lets an actor's
params through as `main` does).
