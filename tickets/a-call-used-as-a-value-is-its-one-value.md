---
created: 2026-12-29
children: a-local-function-s-call-as-a-stdlib-arg-isn-t-its-value, a-forwarded-reply-s-named-value-into-a-remote-service-s-call-isn-t-dropped, a-call-in-markup-s-interpolation-shows-its-reply-s-object, an-element-constructed-in-an-append-s-arg-fails-the-page-s-boot, a-service-call-s-local-arg-in-a-loop-is-evaluated-before-the-loop, a-lambda-whose-value-is-a-tuple-replies-one-value, a-destructure-of-an-if-checks-its-typed-slots-and-takes-apart-a-branch-of-one-value, a-return-of-a-call-replying-the-empty-tuple-is-refused, a-service-read-given-to-list-map-in-a-short-circuit-s-right-operand-isn-t-its-value, a-lambda-s-reply-of-a-held-tuple-loses-its-value-at-its-tail-and-through-another-lambda, rust-an-inlined-local-function-s-fallback-reply-is-bound-as-a-value, rust-a-list-element-or-a-default-in-a-lambda-doesn-t-build, a-function-whose-value-is-a-js-grant-call-replies-nothing
---
# A call used as a value should be its one value

Today: a call standing as an arg, an operand, a lambda's value or in markup can arrive as its whole reply, not its value, and a reply of several values can lose some.

Expect: the front end says whether a call is taken as one value or as its tuple, wherever it stands.

## Order

The front end and js first, then erlang and rust (the user, 2026-12-29). The children are to be
consolidated so: a front-end and js ticket, then one a target, about five bugs in each.

## Where each fails

`front` is the front end's to fix, for every target. From probes on `main` (65bd5e8d3) and the
tickets' own tables; `?` is not checked.

| Bug | Where |
|---|---|
| `a-local-function-s-call-as-a-stdlib-arg-isn-t-its-value` | front, js, erlang |
| `a-forwarded-reply-s-named-value-into-a-remote-service-s-call-isn-t-dropped` | front |
| `a-call-in-markup-s-interpolation-shows-its-reply-s-object` | front, js |
| `an-element-constructed-in-an-append-s-arg-fails-the-page-s-boot` | front, js |
| `a-service-call-s-local-arg-in-a-loop-is-evaluated-before-the-loop` | front, js |
| `a-lambda-whose-value-is-a-tuple-replies-one-value` | front, js, rust |
| `a-destructure-of-an-if-checks-its-typed-slots-and-takes-apart-a-branch-of-one-value` | front, js, erlang, rust |
| `a-return-of-a-call-replying-the-empty-tuple-is-refused` | front, rust |
| `a-function-whose-value-is-a-js-grant-call-replies-nothing` | js |
| `a-service-read-given-to-list-map-in-a-short-circuit-s-right-operand-isn-t-its-value` | js, erlang, rust |
| `a-lambda-s-reply-of-a-held-tuple-loses-its-value-at-its-tail-and-through-another-lambda` | rust |
| `rust-an-inlined-local-function-s-fallback-reply-is-bound-as-a-value` | rust |
| `rust-a-list-element-or-a-default-in-a-lambda-doesn-t-build` | rust |
