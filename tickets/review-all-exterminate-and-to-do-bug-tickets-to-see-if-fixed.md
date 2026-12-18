---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/review-all-exterminate-and-to-do-bug-tickets-to-see-if-fixed
---
# review all exterminate and to-do bug tickets to see if fixed

Any tickets related to type work that are now fixed can be moved immediately to Done


## Done

The 83 bug tickets in Exterminate and To Do, each rechecked on `main` at 99522e26 (js, erlang,
rust, by its own repro): 24 fixed, 9 partly, 50 not.

**Fixed, type work: moved to Done (11).** `a-destructure-of-a-function-field-s-call-takes-its-slots-types`,
`js-a-tuple-of-a-text-through-anything-replies-bracketed`, `an-untyped-empty-overload-has-no-type`,
`a-call-through-a-function-typed-name-types-its-bind`, `a-float-in-a-union-slot-is-tagged-integer-when-whole`,
`js-a-guard-s-forwarded-reply-goes-untyped-when-its-handler-is-called-on-the-wire`,
`a-reply-of-a-call-on-an-actor-of-a-union-is-an-internal-error`, `a-term-given-to-an-anything-param-is-tagged-as-a-list`,
`a-destructured-name-in-an-if-value-is-checked`, `a-call-on-a-nullable-actor-name-has-no-type-where-null-is-ruled-out`,
`a-list-held-as-anything-replies-as-its-cells` (its elements tagged `['Integer', 'Text']`, not the
ticket's `%or`: notes/opre-list-tags-2026-12-10.md rules `%or` out of a `ty`).

**Fixed, not type work: left where they are (13).** `rust-a-function-named-call-doesn-t-build`,
`rust-a-map-s-braced-function-ending-in-return-doesn-t-build`,
`rust-a-no-param-lambda-with-a-braced-body-called-as-the-tail-is-unbound`,
`a-call-of-an-empty-overload-no-clause-is-appended-to-is-unhandled` (a compile error, by a later decision),
`a-call-used-as-a-value-in-an-unbraced-lambda-is-marked-as-in-a-braced-one`,
`rust-a-lambda-local-s-term-value-as-a-handler-s-tail-doesn-t-build`,
`a-named-term-reply-forwarded-from-an-instance-s-guard-goes-out-held`,
`erlang-an-instance-s-member-read-through-a-constructor-param-or-in-a-lambda-replies-null`,
`a-callback-s-reply-is-awaited-in-a-return-if-and-a-lambda-s-value`,
`an-instance-s-function-relays-a-callback-s-reply`,
`a-lambda-replying-a-named-arg-call-s-reply-gives-a-cons-list-on-js-and-rust`,
`a-list-cell-passed-as-the-one-arg-to-another-actor-goes-out-as-a-cons-list-on-js`,
`erlang-a-set-through-a-child-block-may-reply-before-its-subscription-update` (a race: passing
runs aren't proof).

**Partly fixed (9).** `rust-a-local-function-called-twice-moves-its-argument`,
`rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell`,
`a-callback-field-s-call-is-awaited-wherever-its-value-is-used`, `rust-a-concat-of-a-call-on-an-actor-is-quoted`,
`a-positional-destructure-of-an-instance-s-mixed-reply`,
`a-positional-destructure-of-a-mixed-reply-binds-the-whole-tuple`, `rust-a-lambda-s-own-rest-param-doesn-t-build`,
`a-rest-param-replied-whole`, `a-call-of-several-values-taken-as-one-says-no-type`.

The other 50 reproduce as filed. `opre-a-file-removed-between-its-stat-and-its-read-throws-in-a-dir-s-watch`
and `a-params-document-writes-an-optional-param-as-question-mark` were judged from the code, not run.
