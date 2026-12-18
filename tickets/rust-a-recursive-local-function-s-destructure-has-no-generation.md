---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-recursive-local-function-s-destructure-has-no-generation
---
# Rust: a recursive local function's body should generate a destructure

A local function that calls itself is generated as a nested Rust `fn` (`genRecursiveFnDef`,
src/codegen/rust/expressions.js), which generates binds and its reply. Any other statement is a
compile error on rust (`rust: a 'DestructureAssign' in recursive function 'f' has no generation`),
from `rust-inliners-drop-statements-they-don-t-generate`; before, it was dropped. js and erlang
run it.

```brevity
two = () -> (1, 2)
@fact = (n Integer) -> {
  f = (k Integer) : Integer -> {
    a, b = two()
    return if (k <= 1) b else k * f(k - 1)
  }
  r Integer = f(n)
  return r
}
```

The nested `fn` has no `self`, so a call to another of the actor's functions from it (`two()`)
has no path yet either: the destructure needs that first.

## Decisions

- A local function that calls itself is a lambda handler on rust, as one used as a value is
  (`genRustLiftedLambda`, src/codegen/rust/statements.js), holding its own value under its name.
  The handler has `self`, so its body is generated as any lambda's: a destructure, a call of an
  own function, a cell write, a capture of the body around it. The nested `fn`
  (`genRecursiveFnDef`) and its call sites go.

## Done

- Tests in `__tests__/functions/inlined_bodies.test.js`: the ticket's case, a capture, a cell
  write at each call; every target.
- Found: `erlang-two-handlers-local-functions-of-one-name-share-captures` (Exterminate).
- Left: `a-recursive-local-function-replying-several-values` (To Do), failing on rust and erlang.

## Sent back from review (2026-12-09)

A regression on rust: a recursive call as the whole value of an `if`'s branch.

```brevity
@twoParams = (n Integer) -> {
  f = (k Integer, acc Integer) : Integer -> if (k <= 1) acc else f(k - 1, acc * k)
  r Integer = f(n, 1)
  return r
}
```

| | `twoParams(4)` on rust |
|---|---|
| `main` (d051ea69) | replies 24 |
| branch (7be9a074), and the branch merged onto `main` | cargo: `` `if` and `else` have incompatible types ``, the value's branch a `BigInt` and the call's a `Value` (`{ let _cfr = self.call_fn_at(…); BvObject::pack(&_cfr).one_or_null() }`), at the bind and at the reply |

Js and erlang reply 24. Where the call is an operand (`k * f(k - 1)`, this ticket's tests) it is
converted; as a branch's whole value it isn't. The guard form (`if (k <= 1) { return acc }`, then
`return f(k - 1, acc * k)`) builds on the merged tree. `main` has `rustBranchValue`
(src/codegen/rust/expressions.js) for a call on an actor in this position; a lambda's call isn't
read by it.

Before readying again:

1. A recursive call as an `if` branch's whole value takes its reply's one value, read as the
   `if`'s type.
2. A test in `__tests__/functions/inlined_bodies.test.js`: the function above, every target.
3. Refresh onto `main`, the full suite.

Older than this branch, filed apart: `rust-a-local-function-called-twice-moves-its-argument`
(Exterminate), `rust-a-text-if-of-a-literal-beside-a-recursive-call-s-concat-doesn-t-build` and
`rust-a-writer-lambda-ending-in-a-statement-if-is-refused` (Inbox).


## After review (2026-12-18)

Remade on `main` 2bfac507 (100 commits on): `genRustLiftedLambda` became `rustLambdaValue`
(`expressions.js`), so the change is applied there, not rebased.

- `rustLambdaValue(fnNode, typeEnv, selfName)`: a function that calls itself doesn't capture its
  own name. Its arm binds it to its own value (`selfName`, `genRustLambdaArms`).
- A recursive local function is lifted (`genRustLocals`), and a typed bind of its call calls it
  through its value (`handleTypedAssign_FunctionCallExpr`: not inlined). `genRecursiveFnDef` and
  the direct-call path for it (`recursiveFnNames`) go.
- Review item 1 (`twoParams`, a recursive call as an `if` branch's whole value) replies 24 on
  rust: `main` reads a lambda's call there as the `if`'s type now.
- Tests (`functions/inlined_bodies.test.js`, today's wire forms): the ticket's destructure, a
  capture, a cell write at each call, and `twoParams`, on js, erlang, rust and browser. The
  reply-shape matrix ("a recursive local function as an if branch's value") passes on every
  project.

### Probed (after review)

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| destructure in a recursive local function | 49 | 49 | refused (no generation) | 49 | 49 | 49 |
| a capture (`low`) | 72 | 72 | refused | 72 | 72 | 72 |
| a cell write at each call | 24, 10 | 24, 10 | refused | 24, 10 | 24, 10 | 24, 10 |
| `twoParams` (call as a branch's whole value) | 24 | 24 | refused | 24 | 24 | 24 |
| the existing `recursive` (`fact`) | 120 | 120 | refused | 120 | 120 | 120 |

(On `main`, rust refuses the whole script for the destructure; the cases share one build.)
Not probed: two local functions calling each other (`containsSelfCall` sees only a function's own
name), a recursive function replying several values (`a-recursive-local-function-replying-several-values`).

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a recursive local function as an if branch's value`
