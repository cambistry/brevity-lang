---
created: 2026-12-07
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
