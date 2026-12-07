---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/consolidate-test-fixtures-to-one-or-two-per-file
---
# Consolidate test fixtures to one or two per file

From `audit-test-suites` (2026-12-07): each distinct runtime fixture is a Rust build, rebuilt
whenever Rust's codegen changes. 487 fixtures in 276 files; the pattern is one or two per file
(`memory/testing.md`), the limit three.

- Over the limit: `types/type_coercion.test.js` (6), and at 4 `types/type_wire_text`,
  `syntax/use`, `functions/zero_arity`, `classes/constructor_block`, `classes/instances`,
  `types/type_optionality`, `types/type_dependency`, `core_types/structure_literal`.
- At 3, added since 2026-11-18 (about 20): `core_types/object_names`, `operators/brackets`,
  `operators/actor_entries`, `xml/class_reactive_hole`, `services/file.fs`, `types/type_namespaces`,
  `functions/lambda_value`, `operators/pipe`, `classes/constructor_return`, `classes/actor_leaves`,
  `classes/local_and_remote`, `classes/layers_remote`, `classes/layers_remote_block`,
  `run/run_actors`, `classes/extend_remote`, `operators/call_arithmetic`, `classes/super`,
  `syntax/use_factory`, `classes/lexical_scope`, `cam/dependency_address`.
- `npm run test:fixtures` didn't flag `type_coercion.test.js` (6 distinct sources in
  `.fixture-audit.log`): find why the script undercounts it.

Down to two saves about 70 of 487 builds, ~20-25 s of a cold run. Fold scripts, never drop a case.

## Findings (2026-12-07)

- `test:fixtures` doesn't undercount `type_coercion.test.js`: `scripts/fixture_audit.mjs` lists it in
  `EXCEPTIONS` (e3b38f7a, 2026-12-01), its fixtures differing in where the document comes from. It
  folds from 7 to 4: the main script, `options.remotes`, and a class constructed at the top level
  from the header and from `options.remotes`, each a different build by design.
- Down to two: `use`, `zero_arity`, `constructor_block`, `instances`, `type_optionality`,
  `type_dependency`, `type_wire_text`, `lineal_form`, `object_names`, `brackets`, `call_arithmetic`,
  `structure_literal`, `lambda_value`, `type_namespaces`, `constructor_return`, `actor_leaves`,
  `actor_entries`, `class_reactive_hole`, `file.fs`, `dependency_address`, `super`.
- Left at three, each by what it tests: `pipe` and `local_and_remote` (a parent and a child
  actor), `run_actors` (several actors), `layers_remote`, `layers_remote_block`, `extend_remote`
  (a child and a parent file, each compiled with the other's document), `use_factory` (three
  factory-file forms), `lexical_scope` (its scripts give one name a file cell and a local: folding
  them is the conflict they test).
- Folding `use` found `a-local-s-type-leaks-into-another-handler-s-local-of-that-name` (Exterminate):
  the folded script names `@slug`'s local `col`, not `c`, until that's fixed.
- 32 builds fewer, by the folds above; the js audit counts 465 distinct builds after.
