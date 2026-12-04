---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/6e5d15ca33960b0f18d7c7f001ee5242b26803a5
---
# Fix: a remote call's args go without `ty`

From `find-op-and-re-that-travel-without-ty`; rule in notes/untyped-messages-are-suspect-2026-11-27.md.
A call to another actor with literal or typed args sends no `ty` (8 expected sends):
`cam/dependency_address.test.js:64` (`[[{ n: 1 }], 'inc']`), `cam/payload_shape.test.js:44`
(`t.put(k: 1)`), `functions/lambda_value.test.js:72` (`ping(n)`, `n Integer`),
`services/file.fs.test.js:102` (`config.write!("{}", if: v)`), `services/file_views.fs.test.js:112,126,140,154`.

Want: the args' tags go with them on js, erlang and rust, and the tests assert them.
