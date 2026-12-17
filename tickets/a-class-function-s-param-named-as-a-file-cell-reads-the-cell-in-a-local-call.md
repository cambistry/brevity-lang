---
created: 2026-12-16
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
