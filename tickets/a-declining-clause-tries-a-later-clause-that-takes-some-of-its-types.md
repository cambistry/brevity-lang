---
created: 2026-12-04
---
# A declining clause should try a later clause that takes some of its types

Today: this is refused at compile time.

```brevity
f = (n Integer | Text) -> {
  if n == 0 { return unhandled }
  "a"
}
f << (n Integer) -> "b"
```

`return unhandled` (notes/return-unhandled-2026-12-04.md, src/declines.js) runs the later clauses in
the declining one's place, deciding at compile time which take its args. One that takes some of its
types but not all, as here, is refused ("whether clause 2 takes the call can't be known"), as are an
untyped declining param before a typed later clause and rest params.

Expect: such a later clause is tried. That needs a test, at run time, of which type a value is,
which Brevity hasn't got: each target's dispatch tests it (`_bvValuesFit`, `bv_values_fit`), so the
chain could test a later clause's param types as its dispatch would.
