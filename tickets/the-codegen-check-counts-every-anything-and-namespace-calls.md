---
created: 2026-12-22
assigned: Chriss-Mac-mini
depends_on: codegen-decides-nothing-inventory-and-its-check
---
# The codegen check counts every `'Anything'` and namespace calls

Follow-up from the review of `codegen-decides-nothing-inventory-and-its-check`
(notes/codegen-decides-nothing-2026-12-22.md, decision 6). `scripts/codegen_reads.mjs` misses two
kinds of place, so a new one passes `__tests__/codegen/decides_nothing.test.js`.

## Work

- **`'Anything'` given as a type wherever it stands,** not only by `??`, `||`, a conditional, a
  default or a type field written: as an argument, an entry's value, a return. Uncounted today:
  - erl `program.js:1401` (`genProgram`'s `stateVarTypeEnv`): `...childCoercions.map(s => [s.name, 'Anything'])`,
    a coerced child's name typed in codegen.
  - js `expressions.js:1140`, `1144`, `1166` (`genExpr`): `genOneHeld(ctx, …, 'Anything')`, a `$new`'s
    reply typed.
  - a planted `if (!n.ty) return 'Anything'` isn't caught.

  `'Anything'` as a type's own name (a scalar set, `rustType('Anything')` rendering a read type,
  the runtime's `hostTag`, a type's algebra) decides nothing: say how the scan tells the two apart,
  or hold them in the allowlist too.
- **Calls through a namespace import or an alias:** `import * as TI from '../../type_infer.js';
  TI.oneTy(n)`, `SH.rustNameTy(n)`, `const f = rustNameTy; f(n)` aren't counted (the scan takes
  only an Identifier callee). None in codegen today; a new one passes. The same in
  `helperReaders`' walk of `src/`.
- New rows in the allowlist, each under its ticket (`ty-is-the-one-type-field` for a type given),
  and a case of each in the scan's sample test.
