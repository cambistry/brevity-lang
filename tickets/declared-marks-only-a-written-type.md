---
created: 2026-12-22
commit: https://github.com/cambistry/brevity-lang/compare/main...t/declared-marks-only-a-written-type
---
# `declared` marks only a written type

Follow-up from the review of `the-front-test-project`. notes/codegen-decides-nothing-2026-12-22.md
rule 2's carrier: one `Assign`, its `ty` always set and `declared` when written. Decided with the
user (2026-12-22): `declared` means a type was written in the source, nothing else.

The lowered tree marks more. `typeBind` (src/validate.js), called by `typeUntypedBinds` and by the
check at the bind (`INFERRED_BINDS`, a value typed `Anything`), sets `declared` on an untyped bind
it types, and marks it `typeInferred`:

```brevity
@go = {
  j = 2
  k = j + 1
  return k
}
```

| | printed (`printContract`) | `typeInferred` |
|---|---|---|
| `j = 2` | `j Integer` | no |
| `k = j + 1` | `k Integer declared` | yes |

The same in a handler, a private function, a class's function and a lambda body, on `main`.
`__tests__/front/bind.test.js` says "declared only where its type is written" and passes only
because its shapes avoid it. `a-bind-is-one-node-its-type-always-set`'s Done ("or given by a pass
as if written") is superseded.

## Work

- `typeBind` gives the type and leaves `declared` unset; whatever needs "typed by inference"
  reads `typeInferred` or the binding.
- Each codegen path chosen by `declared` (`declaredBind`; js `genTypedBindStmt`, erl `genLocals`,
  rs `handleTypedBind_*`, …, the inventory's rule 2) checked for a bind that leaves it: no
  behaviour change on any target, the full suite.
- `__tests__/front/bind.test.js`: `k = j + 1`, a call bind (`r = f(1)`), an `if` value, a tuple
  written out, undeclared, in a handler, a private function, a class's function, a lambda body
  and at file level; `n Integer = 1` declared in each.

The printer's form stands as `the-front-test-project` proposed it (`b Box`, no value), accepted
with it.

## Done

- **`typeBind`** (src/validate.js) gives the type and marks the bind `typeInferred`, an ordinary
  field (a copy of the node, `{ ...s }`, keeps it as it kept `declared`); it doesn't set `declared`.
- **Two predicates** (src/ast.js): `declaredBind`, a type written; `typedBind`, written or
  `typeInferred`, the old meaning. Every path that chose by `declaredBind`/`undeclaredBind` (26
  files: the checks, the passes, js `genTypedBindStmt`, erl `genLocals`, rs `handleTypedBind_*`,
  the inventory's rule 2) reads `typedBind`/`untypedBind`, so none changes behaviour; moving them
  onto the binding's type is `codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding`. The
  typer's one test for a written type (src/typing.js `bindingTy`) reads `declaredBind`. The three
  places that take a bind off its typed path (`as_check`'s held actor, `public_classes` ×2) drop
  `typeInferred` with `declared`.
- **A call bind's projection** (src/as_check.js): `r = sq(1)` lowers to `asraw…_r = sq(1)` and a
  bind of `r` projected to the reply's type, which `typedAssign` made `declared`. It takes the
  source bind's mark: `declared` only where its type was written (`w Integer = sq(2)`),
  `typeInferred` otherwise.
- **Tests** (`__tests__/front/bind.test.js`): `n Integer = 1` and `w Integer = sq(2)` declared;
  `j = 2`, `k = j + 1`, `r = sq(1)`, `c = if (…) 1 else 0` and `p = (a: 1, b: "x")` not, at file level,
  in a class's function, a private function, a handler and a lambda's body. `printBinds` joins
  the front helpers.
- **Filed:** `a-file-level-call-bind-read-in-arithmetic-is-untyped` (Exterminate): a file-level
  `r = sq(1)` read in a handler's reply arithmetic is refused for want of a type annotation, on
  `main` too; the test reads the file binds through a typed bind. `a-bind-a-pass-makes-isn-t-declared`
  (To Do, this ticket's follow-up): the binds a pass makes for itself (`asraw…`, tuple slots, a
  file's contents, …, about 35 sites) still set `declared`.

### Probed

Generated code, `main` (ae0039a88) beside the branch, from the same sources; each compiles on both.

| Shape | js | erlang | rust |
|---|---|---|---|
| the test's program: every bind shape, five scopes | identical | identical | identical |
| a call bind read in arithmetic (`r = sq(3)`, `k = r + 1`) | identical | identical | identical |
| handler: typed, untyped, rebind | identical | identical | identical |
| guard and tail | identical | identical | identical |
| file level, rebind read by a function between | identical | identical | identical |
| a class's function; `b = Box(3)`, `c Box = Box(4)` | identical | identical | identical |
| a lambda's binds, a capture | identical | identical | identical |
| a function as a value's whole; a named field of a call | identical | identical | identical |
| a flattened class | identical | identical | identical |
| a type block's constants | identical | identical | identical |
| destructure, then a typed bind of one | identical | identical | identical |
| deferred send beside a bind | identical | identical | identical |
| an inner `use` | identical | identical | identical |

Not run: identical code settles each. Lowered tree, `printContract`: `k = j + 1` was `k Integer
declared` on `main`, `k Integer` on the branch; `r = sq(1)`'s `r` likewise.
