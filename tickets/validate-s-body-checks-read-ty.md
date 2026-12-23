---
created: 2026-12-14
depends_on: codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding
assigned: Chriss-Mac-mini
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
