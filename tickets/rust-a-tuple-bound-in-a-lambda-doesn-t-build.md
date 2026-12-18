---
created: 2026-12-13
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-tuple-bound-in-a-lambda-doesn-t-build
---
# Rust: a Tuple bound in a lambda doesn't build

A Tuple written out and bound in a lambda's body fails to build on rust:
`expected Value, found BvObject` at the bind (`let t: Value = BvObject { … }`). js, browser and
erlang reply as expected. Found while working `the-bv-board-builds-and-runs-on-rust`.

```brevity
term Meta(created: Text | null)
@tuple = (cs List[Text]) -> {
  List.map(cs) (c Text) -> {
    m Meta = Meta(created: c)
    t = (created: m.created ?? "")
    t.created
  }
}
```

`{ op: [['2026-12-06'], 'tuple'], ty: [['%t', 'List', ['Text']]] }` replies `['2026-12-06']`.

## Want

It builds and replies so on rust, with a test on every target.

## Done

A Tuple written out (`(created: x)`, `(c, k: 2)`) is held as built, a `BvObject`, wherever it's
bound: a List function's lambda (`expressions.js`, the map's binds), a lambda or `if` block's
binds (typed and untyped), and a local function inlined at its call (`statements.js`
`handleTypedAssign_FunctionCallExpr`), as a handler's body already held it. One predicate,
`writtenTuple` (`types.js`), for those and the handler's existing checks. A field read off one
(`(t).bv_object().named.get(…)`) is a Value (`isFieldRead`), so a lambda's or a branch's value
taken from it is converted to its type and not wrapped as one.

Tests: `functions/loop_and_inlined_lambda_bodies.test.js`: the ticket's map lambda, an untyped
`(c, k: 2)` in a map, one in a filter, in a local function's body and in an `if`'s block, each
replying its field, on js, erlang, rust and browser.

### Probed

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| ticket's map lambda (`m Meta`, `t.created`) | right | right | doesn't build | right | right | right |
| `(c, k: 2)` in a map, `t.k` its Integer value | right | right | doesn't build | right | right | right |
| in a filter, `t.k > 1` | right | right | doesn't build | right | right | right |
| in a local function, inlined | right | right | doesn't build | right | right | right |
| in an `if`'s block, `t.created` its Text value | right | right | doesn't build | right | right | right |

(On `main`, rust's one build of the script fails, so every case there fails.)
Not probed: a Tuple held as a cell, or replied whole from a lambda (`t` as the value, not its field).
