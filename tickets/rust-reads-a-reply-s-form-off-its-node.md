---
created: 2026-12-23
---
# Rust should read a reply's form off its node

Follow-up of `every-bind-takes-one-path`, which replaced `isValueCode` (a regex on generated code
deciding whether it gives a `Value`) with `givesValue`, read off the expression's node.

Today: about 20 other places in src/codegen/rust/*.js decide a value's form by its generated text:
whether code is a reply waited on (`WAITED_REPLY`), a field read (`isFieldRead`), a reply already
taken to its one value (`RUST_ONE_END`, `PACKED_ONE`), a value already wrapped
(`startsWith('bv_val(')`).

Expect: each reads it off the node instead, as `givesValue` does. What the node's kind can't say is
recorded on it where its code is made (`ONE_TAKEN`, `CONVERTED`, `DYNAMIC_ARITH` in
src/codegen/rust/types.js).

## Gate

Generated code unchanged over the corpus and the reply-shape matrix, or each change a row turned
green; `npm run test` green.
