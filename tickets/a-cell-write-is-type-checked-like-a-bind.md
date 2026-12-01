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

## Done (2026-11-29)

- `src/validate.js` (`checkValueFits`, beside `checkInstanceFits`): a write into a cell
  (`x <- v`, a file cell's first value) is judged as a bind of the cell's type, and binds and
  writes both judge Lists (by their element) and declared types: a plain value (a scalar, a List
  of them) that can't be the type is an error. A one-field type takes its field's value
  (`p <- 3` into a `*P`, `type P(Integer)`); a number literal takes any number type; an empty
  List fits any List. A value of a declared type or a class isn't judged here (a presentation
  or an under-destructure may read it as another type; instances are `checkInstanceFits`').
- Tests: `__tests__/operators/set.test.js`.
