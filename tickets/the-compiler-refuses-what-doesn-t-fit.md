---
created: 2026-12-29
children: a-list-bind-doesn-t-check-its-element-s-nullability, fix-an-element-read-of-a-list-of-anything-should-be-nullable, a-composed-value-through-an-if-or-an-element-read-is-refused-at-rest, a-declared-generic-reply-isn-t-judged-against-what-it-returns, a-declared-shape-with-a-slot-missing-compiles, a-reply-s-lone-list-spread-compiles-and-the-targets-disagree, a-tuple-written-out-of-several-values-bound-to-a-bind-of-one-is-refused, a-call-that-may-reply-empty-is-refused-as-a-list-s-element, body-checks-miss-a-lambda-s-constructor-call-and-a-piped-head-s-method, a-field-set-s-value-is-not-checked-against-the-field-s-type, a-service-call-s-args-are-not-checked-against-its-document, a-local-function-s-call-and-an-unbraced-lambda-s-call-aren-t-checked-against-their-params, a-lambda-passed-as-an-arg-is-not-checked-against-its-param, a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args, a-union-arg-to-a-builtin-s-typed-param-isn-t-refused, a-call-of-a-term-a-union-or-an-actor-isn-t-refused-by-its-type, a-read-only-param-takes-a-lambda-that-writes-its-body-s-cell, a-class-calling-a-writer-in-its-body-is-not-said-to-write-while-constructing, a-rebind-of-another-type-is-refused-everywhere, a-function-bound-again-in-a-body-compiles, a-split-declaration-skips-its-type-and-order-checks, an-overload-is-extended-only-before-it-s-referenced, a-header-param-typed-by-a-type-its-own-body-declares-compiles
---
# The compiler should refuse what doesn't fit

Today: a value, a call or a name that breaks a rule compiles, because the check that would refuse it is skipped for some shapes or places.

Expect: each check reaches every place its rule covers, once, in the front end.

## Order

The front end and js first, then erlang and rust (the user, 2026-12-29). The children are to be
consolidated so: a front-end and js ticket, then one a target, about five bugs in each.

## Where each fails

`front` is the front end's to fix, for every target. From probes on `main` (65bd5e8d3) and the
tickets' own tables; `?` is not checked.

| Bug | Where |
|---|---|
| `a-list-bind-doesn-t-check-its-element-s-nullability` | front |
| `fix-an-element-read-of-a-list-of-anything-should-be-nullable` | front |
| `a-composed-value-through-an-if-or-an-element-read-is-refused-at-rest` | front |
| `a-declared-generic-reply-isn-t-judged-against-what-it-returns` | front |
| `a-declared-shape-with-a-slot-missing-compiles` | front |
| `a-reply-s-lone-list-spread-compiles-and-the-targets-disagree` | front |
| `a-tuple-written-out-of-several-values-bound-to-a-bind-of-one-is-refused` | front |
| `a-call-that-may-reply-empty-is-refused-as-a-list-s-element` | front |
| `body-checks-miss-a-lambda-s-constructor-call-and-a-piped-head-s-method` | front |
| `a-field-set-s-value-is-not-checked-against-the-field-s-type` | front |
| `a-service-call-s-args-are-not-checked-against-its-document` | front |
| `a-local-function-s-call-and-an-unbraced-lambda-s-call-aren-t-checked-against-their-params` | front |
| `a-lambda-passed-as-an-arg-is-not-checked-against-its-param` | front |
| `a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args` | front |
| `a-union-arg-to-a-builtin-s-typed-param-isn-t-refused` | front |
| `a-call-of-a-term-a-union-or-an-actor-isn-t-refused-by-its-type` | front |
| `a-read-only-param-takes-a-lambda-that-writes-its-body-s-cell` | front |
| `a-class-calling-a-writer-in-its-body-is-not-said-to-write-while-constructing` | front |
| `a-rebind-of-another-type-is-refused-everywhere` | front |
| `a-function-bound-again-in-a-body-compiles` | front |
| `a-split-declaration-skips-its-type-and-order-checks` | front |
| `an-overload-is-extended-only-before-it-s-referenced` | front |
| `a-header-param-typed-by-a-type-its-own-body-declares-compiles` | front |
