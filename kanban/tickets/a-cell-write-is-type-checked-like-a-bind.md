---
created: 2026-11-28
---
# A cell write should be type-checked like a typed bind

Today: no `x <- v` is checked at compile time. `n *Integer = 1` then `n <- "x"` compiles, and
so does `ls <- ["x", "y"]` into a cell of `type Lines(Text)`. A typed bind is checked
(`x Integer = "a"`: "Cannot bind 'x Integer' to a value that is Text", `checkAnnotationValue` in
`src/validate.js`), but only for built-in scalars and classes (`canJudgeEnc`).

Want: a write into a cell is judged as a bind of the cell's type is. A value that can't be the
cell's type is a compile error. Judge declared types and `List[T]` as well, for binds and writes.
A one-field type's field value (`x P = 3`, `type P(Integer)`) is scheduled to bind as the type (and so `p <- 3` into a cell of `P`),
so it isn't a mismatch here.
Found while doing `a-type-s-block-declares-no-set`, whose overwrite from another type is written
at the write (`ls <- Lines.from(list)`). Every target.
