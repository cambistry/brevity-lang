---
created: 2026-12-18
---
# A cell with no first value, after another line, isn't declared

Found working `an-overload-that-reads-its-function-s-names-is-no-value`; the same on `main`
(2bfac507).

```brevity
@a = { return 1 }
n *Integer
@set! = (k Integer) -> { n <- k }
```

"'n' is not defined (line 3)". As the file's first line, `n *Integer` declares the cell; after
another line it doesn't, and `n *Integer = 0` there does. Related:
`a-cell-of-a-list-of-functions-after-another-line-reads-as-a-function-type` (a List of functions'
cell after another line).

Want: the cell declared wherever it stands, with a test (compiled and run, every target).
