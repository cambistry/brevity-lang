---
created: 2026-12-29
children: a-file-binding-takes-its-value-s-type, a-dependency-s-function-replying-a-call-has-no-inferred-reply, a-destructure-of-an-optional-shape-field-drops-the-reply-s-ty, a-local-named-function-s-type-settles-its-writes
---
# Every name and call should have its type: the rest

Today: after `every-name-and-call-has-its-type`, a file binding, a dependency's call replying a call, a map's lambda ending in a local, an optional field's destructure, and a local or replied lambda's `writes` still lose their type.

Expect: each takes its type in the front end, as notes/every-name-is-typed-2026-12-08.md holds.

## Order

- `a-file-binding-takes-its-value-s-type`
- `a-dependency-s-function-replying-a-call-has-no-inferred-reply`
- `a-destructure-of-an-optional-shape-field-drops-the-reply-s-ty`
- `a-local-named-function-s-type-settles-its-writes`

`an-instance-s-own-lambda-replied-out-is-typed-without-writes` merged into `a-local-named-function-s-type-settles-its-writes`; `a-map-whose-lambda-ends-in-its-own-local-has-no-reply-type` merged into `a-dependency-s-function-replying-a-call-has-no-inferred-reply`; `a-file-level-tuple-of-function-values-destructured-leaves-its-names-untyped` merged into `a-file-binding-takes-its-value-s-type` (2026-12-29).
