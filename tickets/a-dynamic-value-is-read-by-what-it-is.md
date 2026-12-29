---
created: 2026-12-29
children: a-function-in-a-list-of-anything-goes-out-tagged-as-text, a-function-value-in-a-slot-declared-wider-goes-out-untagged, a-list-of-anything-holds-no-null-element-at-the-door-and-through-as, equality-of-a-dynamic-value-and-a-number-throws-on-js-and-erlang, erlang-and-rust-read-a-function-value-s-own-tag, erlang-and-rust-a-function-value-forwarded-through-a-lambda-s-anything-slots-is-text, erlang-a-class-s-lambda-held-as-anything-fails-its-as, a-rest-param-s-profile-in-a-function-tag
---
# A dynamic value should be read by what it is

Today: a value held as `Anything`, or in a slot declared wider than it, is tagged, compared or checked by the slot rather than by the value, differently per target.

Expect: each target reads a dynamic value's own type, a function value's included.

## Order

The front end and js first, then erlang and rust (the user, 2026-12-29). The children are to be
consolidated so: a front-end and js ticket, then one a target, about five bugs in each.

## Where each fails

`front` is the front end's to fix, for every target. From probes on `main` (65bd5e8d3) and the
tickets' own tables; `?` is not checked.

| Bug | Where |
|---|---|
| `a-function-in-a-list-of-anything-goes-out-tagged-as-text` | js, erlang?, rust? |
| `a-function-value-in-a-slot-declared-wider-goes-out-untagged` | js, erlang, rust |
| `a-list-of-anything-holds-no-null-element-at-the-door-and-through-as` | js, erlang, rust |
| `equality-of-a-dynamic-value-and-a-number-throws-on-js-and-erlang` | js, erlang |
| `erlang-and-rust-read-a-function-value-s-own-tag` | erlang, rust |
| `erlang-and-rust-a-function-value-forwarded-through-a-lambda-s-anything-slots-is-text` | erlang, rust |
| `erlang-a-class-s-lambda-held-as-anything-fails-its-as` | erlang |
| `a-rest-param-s-profile-in-a-function-tag` | front |
