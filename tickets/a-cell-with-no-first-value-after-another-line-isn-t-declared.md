---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-cell-with-no-first-value-after-another-line-isn-t-declared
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

## Done

The body parser (src/parser.js, the service block's loop) read `name *Type [= value]` as a cell
only while the body had no function yet (`functions.length === 0`). After one, `n *Integer` was
consumed by nothing that kept it (the line vanished: a silent acceptance), and `fs *List[() ->
(Integer)] = […]` went to the typed-function path. The condition is gone: a cell is a cell
wherever it stands, in a file's body and a class's.

This also fixes `a-cell-of-a-list-of-functions-after-another-line-reads-as-a-function-type`: the
same condition. Its test is here too; that ticket waits on this one landing.

Test: `__tests__/operators/ref.test.js`, "ref — a file cell after a function", every target: `n
*Integer` after `@first`, written by `set!` and read (`4`); `fs *List[() -> (Integer)] = [() ->
1, () -> 2]` after it, `List.size(fs)` `2`.

### Probed

js compile, `main` (a87d98fb) beside the branch; the parser is shared.

| Shape | `main` | branch |
|---|---|---|
| the ticket's: `@a`, then `n *Integer`, then `n <- k` | "'n' is not defined (line 3)" | compiles; runs (test) |
| `@a`, then `fs *List[() -> (Integer)] = [() -> 1]` | "function signature mismatch" | compiles; runs (test) |
| a class's body: `@a`, then `n *Integer`, then `n <- k` | "'n' is not defined" | compiles |
| `n *Integer` as the first line (existing) | compiles | compiles |
| the rest of the suite | | full js green |
