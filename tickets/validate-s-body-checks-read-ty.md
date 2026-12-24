---
created: 2026-12-14
assigned: christohersmbp3
commit: https://github.com/cambistry/brevity-lang/compare/main...t/validate-s-body-checks-read-ty
---
# Validate's body checks read `ty`

Left by `typed-tree-bindings-and-one-typing-pass` (notes/typed-tree-one-typer-2026-12-12.md,
step 2). The typer (src/typing.js `typeProgram`) runs early in `validateProgram`, and every
node has its `ty` after it. `validateBody` (src/validate.js) still types what it checks from a
`typeEnv` of its own, built and threaded through about 1100 lines (its own lambdas' and blocks'
envs, `inferType` under them); `typeSlotLambdas` types a slot lambda's params from that env
(`typeLambdaParams` already takes the typer's).

Want: `validateBody`'s checks read each node's `ty` and each name's binding, its `typeEnv` and
its scope building deleted; `typeSlotLambdas` gives way to `typeLambdaParams`. Each check's
message kept. Gate as the one-typer ticket's: generated code identical to `main` per target, or
each difference a report row turned green; the reply-shape report no row worse; `npm run test`
green; more lines deleted than added.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Done (2026-12-23)

- `validateBody` (src/validate.js) reads each name's type from its binding (`nameTyOf`: a read's
  `binding.ty`; a write's, `n <- v` and `x.f = v`, by the binding it names) and each value's from
  `inferType(e)` with no scope. Its `typeEnv` param and every map behind it are deleted: the
  constructor's and each function's `buildTypeEnv`, `actorStateTypes`, the state merge, the nested
  blocks' and slot lambdas' envs (`withOuterNames`), the `sub` handler's param clearing, the loop
  typing unannotated construction binds by class (the typer types them), the wrapper sites'
  `siteTypeEnv`, and the env params of `soleRemoteClassOf` (deleted, unused), `replyClass`,
  `remoteReturnShapes`, `validateConstructorCall`, `validateRemoteCall`, `validateLoweredCall`,
  `matchRemoteSigs`, `inferArgType`, `inferExpressionTypeEnc`, `literalShape`, `calleeParams`.
  `checkProfileParamCalls` keeps only its profiles' scope.
- `typeSlotLambdas` writes no type: it finds the slot lambdas and keeps its checks ("… passes 'v'
  an Integer, which isn't a Text", "… gives its function N values, and it takes M"). An untyped
  slot-lambda param is the typer's, decoded by `typeLambdaParams`, which also types an overload
  piped into: each head of no type takes its arg's type, its binding typed and the head `decoded`.
- Two gaps the typer had, which the old env hid: a binding only written (`n *Integer = 1`,
  `n <- "x"`) was never typed (src/typing.js `sweep` now types a write's binding as a
  declaration's); `&Svc.f`'s lambda (src/bare_calls.js) took its params' types only from a type
  written as text, not a document's `typeEnc`.
- `front` test: `__tests__/front/binding.test.js` "a name's binding, written or passed" (a cell only
  written; a piped overload's head, decoded; `&Svc.f`'s param, its document's type). No contract
  field added.
- Lines: 160 added, 183 deleted (the test's 38 included).

### Gate

Every source the front and js projects compile (6,734, recorded from `main`'s run), compiled on
js, erlang and rust with each recorded option set, `main` against the branch: 20,328 outputs,
20,317 identical, no error gained, lost or reworded. The 11 that differ (7 sources), each a type
the branch has and `main` dropped:

| Source | Targets | `main` | Branch |
|---|---|---|---|
| a file cell never read (`x = (a) * 3`, `squared = side ** two`, `printing = count == 4`, `v = 1.5e+0`): 4 sources | rust | `bv_val(…)`, untyped | `bv_bigint_to_value` / `json!` / `bv_float_value`, as a read cell gets |
| `x = Greeter.greet(name: "a")`, never read | js, erlang, rust | one `as` | two, as `main` gives it once `x` is read or typed (the doubled check is `main`'s) |
| `k \|> ((k > 5) -> 0, y -> y + 1)`, `k Integer` | js, erlang, rust | `y` checked `Integer` on entry, and again where it's read | checked once, on entry |
| `List.map(["a", "b"], &Echo.echo)` | erlang | `__arg0 = bv_held_pid_(…)` | `__arg0 = lists:nth(…)`: a `Text`, no pid |

The reply-shape report, `main` against the branch: no row worse or better on any target (js 4,584, erlang 4,532, rust 4,423, browser 4,584 of 4,617).

### Probed

24 shapes compiled on `main` and the branch, on js, erlang and rust: every one alike on all three. No shape went from an error to compiling, so none needed a run beyond the suite:

| Check | Where | Both |
|---|---|---|
| method a class lacks, on a construction | handler, lambda, `if` block, class fn, a param of the class, an outer name in a lambda, a cell | "'C' has no method 'nope'" |
| a Text has no method | param; outer name in a lambda | refused |
| `<-` of the wrong type | handler; `over` lambda | "Cannot set 'n *Integer' …" |
| `sub` param shadowing a cell | handler | ok |
| slot lambda typed wrong | `sub n`, `over`, a function-typed param, a piped overload | "… passes 'v' an Integer, which isn't a Text" |
| `reduce` given too many params | | "… gives its function 3 values, and it takes 4" |
| constructor arg wrong type | literal; a typed name | "'C()' constructor positional arg 1 …" |
| a name rebound in a block | | "Cannot re-bind 'c' inside an if block …" |
| piped head typed by its arg; `&E.echo` as a value; a function-typed param's lambda | | ok |

Gap left, the same on `main`: a service's function takes args of any type (`E.echo(5)`, `echo
(Text)`), filed `a-service-call-s-args-are-not-checked-against-its-document`. Not probed: runtime
behaviour beyond the suite (no generated code changed but the rows above).
