---
created: 2026-12-22
---
# A bind a pass makes should not be marked `declared`

Follow-up of `declared-marks-only-a-written-type`: `declared` means a type was written in the
source, nothing else (the user, 2026-12-22). That ticket took it off the binds the checks type from
their values (`typeBind`) and off the projected half of a source call bind (`r = sq(1)`,
src/as_check.js).

Today: the binds a pass makes for itself still set `declared: true` with the type the pass gives
them: `as_check`'s `typedAssign` (an `asraw…` reply, an arg hoisted), `tuple_slots`,
`type_namespaces`' file and key binds, `validate`'s destructure and spread lowerings, `super_calls`,
`flatten_classes`, `extract_passes`' request fields, rust `expressions.js:2243` and
`handlers.js:113`, about 35 sites (`grep -rn "declared: true" src`).

## Expect

- A bind a pass makes is typed as it is (`typeNameEnc`, its binding's `ty`) and marked as the
  pass's, not `declared`; `typedBind` (src/ast.js) holds it on the paths that read a bind's type
  by it, until `codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding` removes those.
- Its source bind's mark kept where the pass rewrites a source bind (as the projected `r` keeps it).
- No behaviour change: generated code identical per target, the full suite.
