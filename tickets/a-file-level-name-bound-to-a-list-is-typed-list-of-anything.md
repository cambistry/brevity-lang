---
created: 2026-12-19
---
# A file-level name bound to a List is typed `List[Anything]`

Found working `a-value-bound-again-at-file-level-is-an-internal-error` (2026-12-19), on `main`
(a87d98fb) and its branch.

```brevity
xs = [1]
xs = ["a"]
@f = { return xs }
```

compiles: a change of type at file level, which the rebind checks refuse in a body. The file's
cell for `xs = [1]` is declared `List[Anything]` (the parser's `stateVarDecls`, and the typed
tree's binding), wider than its value, so neither the body's rebind check nor
`a-rebind-of-another-type-is-refused-everywhere`'s typed-tree one has a type to hold it to. A
scalar is typed by its value (`g = 5` is an `Integer` cell), and `g = "a"` after it is refused.

## Want

- A file-level bind with no type written is typed by its value, a List by its element, as a
  body's is: `xs = [1]` is a `List[Integer]` cell.
- The program above is refused in the rebind's words, every target; `xs = [1]`, `xs = [2]` still
  compiles and a handler sees `[2]`.
