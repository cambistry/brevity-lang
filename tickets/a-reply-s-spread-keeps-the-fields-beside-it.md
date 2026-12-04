---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/b64f8c885e4ab962092b6ffbec27551aed593431
---
# Fix: a reply's spread keeps the fields beside it

Found in `an-object-s-names-are-sorted-and-unique`. On js, erlang and rust, a reply with a spread
sends the spread's fields alone, dropping everything else, with no error:

```brevity
@plus = {
  a Object = (x: 1, y: 2)
  return ...a, z: 3          // replies { x: 1, y: 2 }: z is dropped
}
@two = {
  a Object = (x: 1)
  b Object = (y: 2)
  return ...a, ...b          // replies { x: 1 }: b is dropped
}
```

Each target takes the first spread and ignores the rest of the fields (JS `genReBody`, Erlang
`program.js`/`statements.js`, Rust `expressions.js`/`handlers.js`/`statements.js`).

Want: the reply is every field, spreads and named alike, its names sorted. A name given twice is
an error (the default `an-object-s-names-are-sorted-and-unique` takes for the note's open
question, "a spread that repeats a name"): a runtime error when a spread brings it, since only
then is the clash unknown until it runs. Tests on js, erlang and rust: both cases above, and a
clash (`a` holding `z`, `return ...a, z: 3`).
