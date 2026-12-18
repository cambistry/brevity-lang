---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-map-of-a-named-lambda-inside-an-if-doesn-t-build
---
# Rust: a map of a named lambda inside an `if` doesn't build

Found reviewing `a-lambda-local-replying-a-call-of-several-values-on-an-instance`. On `main`, js
and erlang compile this; rust refuses it ("rust: a map's function has no value to map to",
`src/codegen/rust/expressions.js`, the `List.map` inliner):

```brevity
@f = (n Integer) -> {
  w = (x Integer) -> x + 1
  if n == 0 {
    ys List[Integer] = List.map([1, 2], &w)
    return ys
  }
  return [0]
}
```

The same map outside the `if` builds. Expected: `[2, 3]` for `n` 0, every target. Runtime test.
Related: `rust-a-map-s-braced-function-ending-in-return-doesn-t-build` (Exterminate).

## Done

A local function named in a branch is lifted to a value (`w` in `lambdaVarNames`), and a branch's
bind generates its map without the body's `fnDefs`, so the map had no node to inline. A map's or
a reduce's `&w` naming a function held as a value calls it through its value for each element
(`callFnCode`, as a call `w(x)` does), in `src/codegen/rust/expressions.js`. A reduce in a branch
had the same gap (`"a reduce's function has no value to fold"`), fixed alike; its code opens as a
fold's (`{ let _cv = `), so a typed bind takes its Value as the bind's type.

Test: `__tests__/functions/list_function_of_a_named_lambda_in_a_branch.test.js` (the ticket's
guard and past it, a capture, an `else` branch, a reduce), on js, erlang, rust and browser.

### Probed

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| the ticket's guard, `n` 0 / 1 | [2, 3] / [0] | [2, 3] / [0] | refused (no value to map to) | [2, 3] / [0] | [2, 3] / [0] | [2, 3] / [0] |
| the lambda reads a local (`k`) | [21, 22] | [21, 22] | refused | [21, 22] | [21, 22] | [21, 22] |
| in an `else` branch | [6, 8] | [6, 8] | refused | [6, 8] | [6, 8] | [6, 8] |
| `reduce 10, [1, 2, 3], &add` in a branch | 16 | 16 | refused (no value to fold) | 16 | 16 | 16 |
| `reduce` with no seed, `t Integer \| null` | 6 | 6 | refused | 6 | 6 | 6 |
| `if (c) List.map(…, &w) else [0]` as a bind's value | [2, 3] | [2, 3] | refused | [2, 3] | [2, 3] | [2, 3] |
| `&w` mapped and `w(5)` called in one branch | [2, 3], 6 | [2, 3], 6 | refused | [2, 3], 6 | [2, 3], 6 | [2, 3], 6 |
| in a class's function | [3, 6] | [3, 6] | refused | [3, 6] | [3, 6] | [3, 6] |

On `main`, rust refuses each script whole (the map), so its rows share one refusal; the reduce rows
were probed in a script with maps too. `List.filter([1, 2, 3], &p)` in a branch
replies [2, 3] on js and rust on the branch (no change; its lambda is taken by another path).
Not probed: a lambda of two params mapped (index and element).

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `program: a map of a named lambda inside an if`
