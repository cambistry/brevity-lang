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
- The gate: `$S/gennorm.mjs <root> <target> <out>` hashes each matrix shape's and program's
  generated code; compared with a hash of `main`'s per target. Differences so far: `a mixed List
  held as anything | bound | guard` and its fall-through on js and erlang (the env typed `v`
  `List[Integer]` for `[1, "a"]`; its binding says `List[Integer | Text]`; the row fails on `main`
  too).
- `src/shape_holds.js` `nameTy(node)` (a name's binding's type; a rest param's none, as the env
  gave) and `captureTy(fn, name)` (a capture's, read where the lambda reads it).
- js: done. `ctx.currentTypeEnv`, `buildTypeEnv` and `bindLocalType` gone; `declaredNames` (a Set)
  seeds each body's SSA scope, which is all the env's keys were for.
- erlang: every `typeEnv.get` reads a binding; `ctx.currentTypeEnv` is `ctx.fnValuesSelfSent` (in a
  handler's body, a function value is called by its address: the env was set only there). The
  env is still built (`buildTypeEnv`) for its `.has` reads and `genLocals`'s loop finding locals
  that hold an address (`localInstanceVars`, a receiver found by form): next, the receivers by `ty`,
  then the env a Set of names.
- erlang receivers: \`selfSpawnedRefs\` gone. Each read is \`heldInstance\` (by \`ty\`), or \`heldHere\`
  where the set alone was read (a class's own cell is reached as its cell). The blocks that
  inferred a self-returning call's bind by form are gone; \`fileChildRefs\` and \`classParams\` too.
  \`ActorFieldSet\` and \`EntryAddress\` point to their object's binding (src/names.js).
  Generated code: 48 shapes differ beyond the two above, each a file-level cell holding an instance,
  read in a lambda: \`bv_child_call_\` on \`main\`, \`bv_inst_call_\` here (the same pid; the old set
  missed the name only there). The erlang report: no row worse, none better.
- rust: not started. Notes: its env gives a rest param \`Tuple\` and a local function \`Function\`
  (a rust nameTy keeps both); its \`'$' + name\` keys are never written (those reads are
  \`inferLiteralType\` alone).
