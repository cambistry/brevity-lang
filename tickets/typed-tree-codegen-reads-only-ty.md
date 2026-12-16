---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/typed-tree-codegen-reads-only-ty
---
# Typed tree: codegen reads only `ty`

Phase 2 of `notes/typed-tree-2026-12-09.md` (decision 6), as `notes/typed-tree-one-typer-2026-12-12.md`
leaves it. Folds `typed-tree-js-codegen-reads-ty`, `typed-tree-erlang-codegen-reads-ty` and
`typed-tree-rust-codegen-reads-ty` (the user, 2026-12-15). Waits on
`typed-tree-bindings-and-one-typing-pass` landing: its step 3 made every target read `ty` through
`heldTy` (src/shape_holds.js), and no codegen calls `inferType`. What's left, per target:

- **Scopes built by codegen:** each target's `buildTypeEnv` (js, erlang, rust) and the envs threaded
  from it (`ctx.currentTypeEnv` in js and erlang, a lambda's capture types, rust's `capTypeEnv`)
  build a name's type from the bindings (src/names.js `declares`). A name's node holds its
  binding's `ty`: read it there, and the envs go.
- **Receivers found by form:** rust's `heldInstance`, `instanceReceiverClass`, `isStateChildCall`,
  `selfSpawnedRefs`, `instanceLocals`; erlang's `heldInstance`, `selfSpawnedRefs`,
  `mayHoldBuiltActor`. A receiver's `ty` says it's an actor and its class (the typer's
  `receiverClassesBy`): read it.
- **Validate's marks:** rust reads `valueTypeEnc` and `fnValueTyped` (expressions.js,
  statements.js), which `typeLambdaParams` and `typeUntypedBinds` copy from the typer's bindings:
  read `ty`, and the copies go.
- **Fallbacks for a type not known:** a reply's `ty` dropped when a slot's type is unknown
  (`genTyBody`, js and erlang), an unknown type held as `Value` and a conversion to a type's default
  (rust). Every node is typed, so a missing `ty` throws as a compiler bug, as rust's `toJsonValue`
  does ("a value reached rust codegen with no type").

Gate as the one-typer ticket's: generated code identical to `main` per target over every matrix
shape and program, or each difference a report row turned green, named; the reply-shape report, no
row worse; `npm run test` green; more lines deleted than added.

## Done

On `t/typed-tree-codegen-reads-only-ty`, on 59d1c3d5; `src/` +728 −729 lines, tests +39.

- **Scopes:** every target reads a name's type from its binding (src/shape_holds.js `nameTy`,
  `captureTy`, `rustNameTy`). js's `buildTypeEnv`, `ctx.currentTypeEnv`, `bindLocalType` and the
  `outerEnv` threading gone; erlang's and rust's envs are Sets of the names a scope holds
  (src/codegen/local_names.js `localNames`, `bindLocalName`, shared by the three). Compiler-written
  names are bound as the user's are: src/as_check.js's locals and reads, src/chains.js's temps
  (src/names.js `declare`, `point`); `ActorFieldSet` and `EntryAddress` point to their object's
  binding; a lambda's params are marked `lambdaParam`.
- **Receivers by `ty`:** erlang's `selfSpawnedRefs`, `mayHoldBuiltActor`'s form tests and the
  blocks typing a self-returning call's bind gone (`heldInstance` by `ty`, `heldHere`,
  `holdsAddress`); rust's `selfSpawnedRefs`, `classParams`, `instanceLocals` gone
  (`spawnedClassOf`, `holdsAddress`). `ownClassNamed` maps a `!` class's type to its actor; the
  typer types a call of a `!` function whose every path returns self as its receiver (src/typing.js
  `send`), and a private class's address by its `:~name` form.
- **Fallbacks:** a reply's slot with no type throws as a compiler bug on js and erlang (`genTyBody`)
  as rust's `toJsonValue` does; each rust site passes its value's `ty` where it took a literal's.
- **A lambda's value converted by its type** (rust, where `bv_val` took any): a call's one value
  passes as a Value only when taken last (`RUST_ONE_LAST`, src/codegen/rust/types.js), so
  `List.size(f(x))` in a map's lambda is converted (the board's `heightsOf!` didn't build); a
  runtime test on every target (`__tests__/functions/lambda_tail_own_call.test.js`), failing on
  rust without it. No matrix shape's code changed.
- **Validate's copies** (`typeLambdaParams`, `typeUntypedBinds`, read as `p.typeEnc` and
  `s.typeNameEnc`) stay: filed as `codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding`
  (To Do). rust's `fnValueTyped` is its own codegen's mark (a call's reply held as it comes), not
  validate's.
- **Fixes** `rust-a-param-instance-s-reply-returned-named-from-a-guard-goes-out-as-a-list`: its case
  a runtime test on every target (`__tests__/classes/instance_replies.test.js`), failing on `main`'s
  rust (`k: [2]`).

`npm run test` green, the board's on every target included (`review.mjs`).

### Probed

The reply-shape report (`npm run report:shapes -- <target>`): every shape in each place (handler,
private, class, braced lambda, lambda, braced lambda's body, guard, guard's fall-through, capture,
instance's function; bare, named, whole, bound, typed; on the wire where a shape has one) and the
17 programs, built and run on `main` (47edd1e8) and the branch.

| Target | `main` | Branch | Worse | Better |
|---|---|---|---|---|
| js | 4187 of 4617 | 4187 of 4617 | 0 | 0 |
| erlang | 3986 of 4617 | 3986 of 4617 | 0 | 0 |
| rust | 3333 of 4617 | 3335 of 4617 | 0 | 2: `a param of a class` and `…, its published param`, named, guard |

Generated code against `main` over the same 3551 shapes and programs (hash per shape):

| Target | Differ | Each, named |
|---|---|---|
| js | 2 | `a mixed List held as anything \| bound \| guard` and its fall-through: tagged `List[Integer \| Text]` from the binding, where the env said `List[Integer]` (fails on both) |
| erlang | 50 | those 2; 48 a file-level cell's instance read in a lambda: `bv_inst_call_` for `bv_child_call_`, the same pid (pass on both) |
| rust | 207 | those 2; 144 `reduce`, `a map`, `a map's concat of a call on an actor`: a lambda's value converted by its type (`bv_bigint_to_value`, `json!`) for `bv_val` (pass on both); 30 `a call of a braced lambda replying its rest param`: its tuple read as a tuple (fails on both, the same refusal wanted); 31 a call on an instance in a guard's branch or a braced lambda's body (`a cell of an instance`, `a published constructor param of an instance`, `a param of a class`, `a forwarded reply of a union`, `an if of an instance's published param`): the bind typed as the unguarded path's, the 2 better rows among them |

Not probed: the board's tests (no `kanban/` change).
