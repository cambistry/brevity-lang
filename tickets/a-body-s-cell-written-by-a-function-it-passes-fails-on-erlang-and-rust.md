---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-body-s-cell-written-by-a-function-it-passes-fails-on-erlang-and-rust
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

## Done

A lambda that writes a cell of the body it's written in is tagged `writes: true` (`src/effects.js`),
so a `=>` param takes it. On erlang and rust its arm reads and writes the body's cells in their
places (`ref_m`, `self.refs`) and doesn't capture them. That holds because the call runs while the
body does. Test: `__tests__/functions/body_cell_written_by_a_passed_function.test.js`.

Left for later: the `&f!` case (`1`) needs `a-body-s-writing-local-function-passed-by-reference`,
so it's filed as `a-body-s-cell-written-by-a-local-function-passed-by-reference-is-tested`. The
same shape in a class's handler needs `a-class-s-writing-lambda-given-to-the-file-s-function-errors`,
filed as `a-class-s-handler-cell-written-by-a-lambda-it-passes-is-tested`.

### Probed

Each shape run as its own step. `main` is 165220cf9.

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `fire!(() -> { m <- 2 })`, reply `m` | 2 | fails | refused ("Cannot set 'm'") | 2 | 2 | 2 |
| `twice!(() -> { m <- m * 3 })` from 1 | 9 | fails | refused | 9 | 9 | 9 |
| `look(() -> m + 1)`, a reading param, m 4 | 5 | fails | refused (the script's other bodies) | 5 | 5 | 5 |
| a lambda inside a lambda writing `m` | 6 | fails | refused | 6 | 6 | 6 |
| a class's handler cell, lambda to the file's `fire!` | not probed | not probed | not probed | `ex: error` | `ex: error` | `re: 0` (filed) |

The browser target passes the test file on the branch. Not probed: named args, a guard, a
function's whole value.
