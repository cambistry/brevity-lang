---
created: 2026-12-29
children: a-class-can-t-use-the-file-s-function-as-a-value, two-function-values-share-an-address-or-have-none, a-function-an-actor-in-the-file-hands-out-can-t-be-called-back, a-body-s-cell-written-by-a-function-it-passes-fails-in-two-places, a-local-ref-cell-holding-a-lambda-written-calls-the-first-lambda, a-call-through-a-function-param-reaches-another-name-than-the-param-s, a-constructor-given-as-an-arg-is-called-as-the-function-it-is, fix-a-local-function-s-name-rebound-is-unchecked, fix-a-local-function-calling-one-bound-after-it-compiles-and-fails-on-every-target, a-file-level-tuple-of-function-values-destructured-leaves-its-names-untyped
---
# A function value should reach the function it names

Today: a function value made in a class, inherited, captured, handed out or given to another actor can name the wrong function, or one no arm answers.

Expect: a function value's address is decided once, in the front end, and a call to it reaches that function with its captures and its cells.

## Order

Its 14 open bugs were merged into these 5 (2026-12-29): the front end and js first, then erlang and rust. One was a service call's unchecked arg, and is merged into `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`.

| Ticket | Bugs merged | Where |
|---|---|---|
| `a-class-can-t-use-the-file-s-function-as-a-value` | 4 | front, js, erlang, rust |
| `two-function-values-share-an-address-or-have-none` | 4 | front, js, erlang |
| `a-function-an-actor-in-the-file-hands-out-can-t-be-called-back` | 3 | js, erlang, rust |
| `a-body-s-cell-written-by-a-function-it-passes-fails-in-two-places` | 2 | front, js, erlang |
| `a-local-ref-cell-holding-a-lambda-written-calls-the-first-lambda` | kept as it is | front, rust |
| `a-call-through-a-function-param-reaches-another-name-than-the-param-s` | 2 | js, rust |
| `a-constructor-given-as-an-arg-is-called-as-the-function-it-is` | added 2026-12-29 | front, js, erlang, rust; waits on its design question |
| `fix-a-local-function-s-name-rebound-is-unchecked` | added 2026-12-29 | front |
| `fix-a-local-function-calling-one-bound-after-it-compiles-and-fails-on-every-target` | added 2026-12-29 | front |
| `a-file-level-tuple-of-function-values-destructured-leaves-its-names-untyped` | added 2026-12-29 | front |

`rust-a-function-param-passed-on-by-reference-to-another-function-doesn-t-build` and `js-a-function-param-named-with-a-bang-generates-invalid-code` were added and merged into `a-call-through-a-function-param-reaches-another-name-than-the-param-s` (2026-12-29).
