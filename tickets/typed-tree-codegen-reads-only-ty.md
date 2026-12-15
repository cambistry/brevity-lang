---
created: 2026-12-15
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

## Progress

Working notes (the branch `t/typed-tree-codegen-reads-only-ty`):
- The gate: the scratchpad's `gennorm.mjs <root> <target> <out>` hashes each matrix shape's and
  program's generated code, compared with `main`'s per target.
- `src/shape_holds.js`: `nameTy(node)` (a name's binding's type; a rest param's none, as the env
  gave), `findBinding`/`captureTy(fn, name)` (a capture's, where the lambda reads it),
  `rustNameTy` (rust's: a rest param `Tuple`, a local function `Function`, a compiler-written
  declaration its written type). src/as_check.js binds the locals it writes (`declare`, `point`,
  src/names.js); `ActorFieldSet` and `EntryAddress` point to their object's binding.
- js: done. `ctx.currentTypeEnv`, `buildTypeEnv`, `bindLocalType` gone; `declaredNames` (a Set)
  seeds each body's SSA scope, all the env's keys were for.
- erlang: done for envs and receivers. Reads by binding; `ctx.currentTypeEnv` is
  `ctx.fnValuesSelfSent` (in a handler's body a function value is called by its address: the env
  was set only there); the env a Set of names (`src/codegen/local_names.js`, shared with rust);
  `selfSpawnedRefs` gone (`heldInstance` by `ty`, `heldHere` where the set alone was read); the
  blocks inferring a self-returning call's bind by form gone; `localInstanceVars`'s loop is
  `holdsAddress(ctx, node)` at each read.
- rust: envs done. Reads by `rustNameTy`; envs are Sets (`scopeNames`, `cellNames`);
  `holdsAddress(node)`; the never-written `'$' + name` reads gone.
- Rebased onto 47edd1e8 (the number lexeme). Rust receivers done: `selfSpawnedRefs`,
  `classParams`, `instanceLocals` gone (`spawnedClassOf(node)`, by `ty`; `ownClassNamed` maps a
  `!` class's type to its actor). The typer types a call of a `!` function whose every path
  returns self as its receiver (src/typing.js `send`); `lowerChains`'s temps and as_check's reads
  are bound (src/names.js `declare`/`point`). rust `toJsonValue` throws on no type; each site
  passes its value's `ty` where it took a literal's only.
- Full suite at that point: 946 failures (rust, erlang), down to 16 rust: lambda captures per call
  (Float), instance lists (filter/map), List destructure sources, constructor overloads, `[h, ...t]`,
  null literal, `W` vs `@W!`. Being fixed.
- Generated code against `main`: js 2 differ, erlang 50, rust 47.
  - js and erlang: `a mixed List held as anything | bound | guard` and its fall-through: the env
    typed `v` `List[Integer]` for `[1, "a"]`; its binding says `List[Integer | Text]` (the row
    fails on `main` too).
  - erlang, 48 more: a file-level cell holding an instance, read in a lambda: `bv_child_call_` on
    `main`, `bv_inst_call_` here, the same pid (the old set missed the name only there). The
    erlang report: no row worse, none better.
  - rust, 47: a call on an instance in a guard's branch, whose bind the old block env didn't
    hold (`asraw` typed `Value` there, its type here). Report not yet run.
- Left: rust's receivers by form; validate's copies (`typeLambdaParams`, `typeUntypedBinds`:
  codegen reads `p.typeEnc`/`s.typeNameEnc`); fallbacks to throw; js's dead `outerEnv` threading.
