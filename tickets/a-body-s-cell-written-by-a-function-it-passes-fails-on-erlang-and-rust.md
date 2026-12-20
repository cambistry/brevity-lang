---
created: 2026-12-20
---
# A body's cell written by a function it passes fails on erlang and rust

Found probing `a-body-s-writing-local-function-passed-by-reference` (2026-12-20). On `main`
(165220cf9):

```brevity
fire! = (f () => ()) -> { f() }
@lamCell! = {
  m *Integer = 0
  fire!(() -> { m <- 2 })
  return m
}
```

js replies `2`; erlang `ex: { "lamCell!": "error" }` (a `badmatch` in `self_send`); rust's codegen
refuses it: "Cannot set 'm' — only 'ref' variables and actor references support '<-'". The same with a
local function (`f! = { m <- 1 }`, `fire!(&f!)`) on that ticket's branch: js `1`, erlang
`ex: error`, rust refused alike.

Want: `2` (and `1`) on every target, a test beside
`__tests__/functions/local_writing_fn_by_reference.test.js`.
