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
