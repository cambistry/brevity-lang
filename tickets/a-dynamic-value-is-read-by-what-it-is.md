---
created: 2026-12-29
children: a-dynamic-value-is-read-by-its-slot-s-type, erlang-doesn-t-read-a-function-value-s-own-type, rust-doesn-t-read-a-function-value-s-own-type, a-rest-param-s-profile-in-a-function-tag, a-forwarded-reply-of-a-union-is-tagged-by-its-value, an-untyped-bind-of-anything-is-tagged-only-on-rust, a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs
---
# A dynamic value should be read by what it is

Today: a value held as `Anything`, or in a slot declared wider than it, is tagged, compared or checked by the slot rather than by the value, differently per target.

Expect: each target reads a dynamic value's own type, a function value's included.

## Order

Its 8 open bugs were merged into these 4 (2026-12-29): the front end and js first, then erlang and rust. `a-function-value-in-a-slot-declared-wider-goes-out-untagged`, `erlang-and-rust-read-a-function-value-s-own-tag` and
`erlang-and-rust-a-function-value-forwarded-through-a-lambda-s-anything-slots-is-text` are split between targets, so
counted in each.

| Ticket | Bugs merged | Where |
|---|---|---|
| `a-dynamic-value-is-read-by-its-slot-s-type` | 4 | front, js |
| `erlang-doesn-t-read-a-function-value-s-own-type` | 4 | erlang |
| `rust-doesn-t-read-a-function-value-s-own-type` | 3 | rust |
| `a-rest-param-s-profile-in-a-function-tag` | kept as it is | front |
| `a-forwarded-reply-of-a-union-is-tagged-by-its-value` | added 2026-12-29 | front, js, erlang, rust |
| `an-untyped-bind-of-anything-is-tagged-only-on-rust` | added 2026-12-29 | front, js, erlang |
| `a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs` | added 2026-12-29 | front, js, erlang, rust |
