---
created: 2026-12-22
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-codegen-check-counts-every-anything-and-namespace-calls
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

## Done

- **Every `'Anything'` given as a type** (`givesType`, scripts/codegen_reads.mjs): one standing as a
  value anywhere counts; one compared (`==`, `===`, `!=`, `!==`, a `case`), a key, a computed
  member's name, an argument of `.includes`, `.has` or `.indexOf`, or in an array of literals alone
  (a set of names) names the type and doesn't. The renderings the ticket asks about (rs
  `rustType('Anything')` in `handleTypedBind_LocalInstanceVar`, the browser runtime's `hostTag`)
  are held in the allowlist, as their position can't tell them apart from a type given. New rows,
  under `ty-is-the-one-type-field`: erl `genChildActorCode` (program.js:1401), js `genExpr` 3
  (`genOneHeld`'s arg), js `genFunctionBodyCode` (statements.js:476, also `genOneHeld`'s), rs
  `bind` (`convertFromValue`), rs `handleTypedBind_LocalInstanceVar`, browser `hostTag`: 33 in all.
- **References, not only direct calls,** in codegen and in `helperReaders`' walk of `src/`
  (`references`): a named import, a namespace's member (`TI.oneTy`), an alias in its own scope
  (`const f = rustNameTy`, `const { rustNameTy: g } = SH`), and a typer or helper handed on as a
  value (`xs.map(rustNameTy)`). A param or local of the same name shadows it. None in codegen
  today: the allowlist's typer and helper rows are unchanged.
- **A bug in the landed `helperReaders`, fixed:** its search shared one `seen` set, so a function
  first met while its caller was still open on a cycle of calls read as no reader on every later
  path. It surfaced as soon as the new walk found more edges (`service_doc.js:entries`, which reads
  `paramTypeEnc`, went missing). Readers are spread back from those that read, along each call.
  Twelve parser functions (`parseTypeText`, `parser_interface`'s, `encodeTypeText`, …) leave the
  reader set: each reached a reader only through `parse`, an entry point the scan already holds
  reads no node. Codegen calls none of them.
- Notes: the inventory's `'Anything'` line (notes/codegen-decides-nothing-2026-12-22.md, rule 1)
  is 33, by target and function; `ty-is-the-one-type-field` says the same.
- Tests (`__tests__/codegen/decides_nothing.test.js`): `'Anything'` given (a return, an argument,
  a mixed array) against named (compared, a `case`, `.includes`, `.has`, a key, a name set); a
  typer and a helper through a namespace, an alias and a destructured alias, handed on, and not
  through a shadowing param or another scope's local; readers through a namespace, an alias, a
  value handed on, and a cycle of calls.

### Probed

No compiler or target source changes (a script, its test and fixture, a note), so generated code
is `main`'s on every target. The check, planted in `src/codegen/rust/statements.js` and removed:

| Plant | main | branch |
|---|---|---|
| `if (!n.ty) return 'Anything'` | not caught | `over … probeA anything` |
| `TI.oneTy(n) + SH.rustNameTy(n)`, namespace imports | not caught | `over … typer:oneTy`, `over … helper:rustNameTy` |
| `const f = rustNameTy; return f(n)` | not caught | `over … probeC helper:rustNameTy`, and no other function's `f` |
| `xs.map(rustNameTy)` | not caught | `over … probeD helper:rustNameTy` |
| the plants removed | | no over, no under |
| `decides_nothing.test.js` on js, erlang, rust, browser | 4 tests | 7 tests, each passing |
