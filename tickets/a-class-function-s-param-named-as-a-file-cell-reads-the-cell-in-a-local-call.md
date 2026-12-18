---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-class-function-s-param-named-as-a-file-cell-reads-the-cell-in-a-local-call
---
# A class function's param named as a file cell reads the cell in a local call

Found readying `overloads-are-tuples-a-the-paren-syntax`; `main` (24f74135) does the same.

```
n *Integer = 0
Namer = *() -> {
  @name = (n Integer) -> {
    g = (x Integer) -> if (x == 0) "z" else "o"
    return g(n)
  }
}
@classGroup = (n Integer) -> Namer().name(n)
```

`op: [[0], 'classGroup']`: `ex: { classGroup: 'error' }` on js and rust (erlang: no reply). A param
may reuse an outer name (`no-shadowing-in-blocks`), so `g(n)` passes the param. The js passes the
cell: the local call's args are `[n.value]` beside `const n__1 = …` for the param. A handler's own
param (no class) is right; a param named otherwise (`k`) is right.

Done when: the param is read wherever the class function's body reads `n`, local function calls
among them, on every target, with a runtime test.

## Done

The cause: `lowerParamScope` (`src/param_scope.js`) gives a param that reuses an outer name a name
of its own, so the parser's reading of that name as a cell (`RefRead`) turns back into the
param's. It looked only at the class's own names, so a class function's param reusing a *file*
name stayed a cell read. It now gathers the names of every actor a class is declared in, out to
the file's. Not only local calls: a guard, a lambda and a named param read the cell too.

Tests: `__tests__/classes/lexical_scope.test.js`, "boundaries — a name reused where it may be":
a class function's param reusing the file's cell (a guard, a local call, a lambda, a tail), a
named param, and a nested class's param reusing its enclosing class's cell.

### Probed

A class function's param `m` reusing the file's cell `m`, and `bump` the file's function; run.

| shape | main js | main erlang | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|
| tail (`-> m`) | ok | ok | ok | ok | ok |
| guard (`if m > 0 { return m }`) | wrong | ok | ok | ok | ok |
| local call (`g(m)`) | error | no reply | ok | ok | ok |
| lambda (`over(…) (z) -> { z + m }`) | wrong | wrong | ok | ok | ok |
| named param (`(m: Integer)`, `g(m)`) | wrong | wrong | ok | ok | ok |
| param reusing a file function (`bump`) | ok | ok | ok | ok | ok |
| nested class's param reusing its enclosing class's cell | not run | not run | ok | ok | ok |

Not probed: rust on `main`; the nested shape on `main` (it failed on the branch before the second
commit, on js and erlang, as the file-level shape fails on `main`).
