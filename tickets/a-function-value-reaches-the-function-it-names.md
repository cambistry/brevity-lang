---
created: 2026-12-29
children: an-enclosing-actor-s-function-as-a-value-in-a-class-is-addressed-as-the-class-s, a-class-naming-a-file-function-by-reference-errors, a-class-holding-an-overload-fails-every-call-on-js, a-lambda-in-an-inherited-function-has-no-arm-row, a-function-reading-only-its-own-cell-is-numbered-as-a-closure, a-capturing-lambda-in-an-indexed-call-errors-on-js, an-overload-s-clauses-from-one-site-share-their-captures, an-own-function-as-a-class-s-construction-arg, a-request-to-an-instance-s-function-value-runs-the-file-s-lambda, a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted, a-handed-out-private-function-called-from-outside-the-file-is-unhandled, a-class-s-handler-cell-written-by-a-lambda-it-passes-is-tested, a-function-value-given-by-name-to-another-file-actor-errors, a-body-s-cell-written-by-a-local-function-passed-by-reference-is-tested, a-local-ref-cell-holding-a-lambda-written-calls-the-first-lambda
---
# A function value should reach the function it names

Today: a function value made in a class, inherited, captured, handed out or given to another actor can name the wrong function, or one no arm answers.

Expect: a function value's address is decided once, in the front end, and a call to it reaches that function with its captures and its cells.

## Order

The front end and js first, then erlang and rust (the user, 2026-12-29). The children are to be
consolidated so: a front-end and js ticket, then one a target, about five bugs in each.

## Where each fails

`front` is the front end's to fix, for every target. From probes on `main` (65bd5e8d3) and the
tickets' own tables; `?` is not checked.

| Bug | Where |
|---|---|
| `an-enclosing-actor-s-function-as-a-value-in-a-class-is-addressed-as-the-class-s` | js, erlang, rust |
| `a-class-naming-a-file-function-by-reference-errors` | js, erlang, rust |
| `a-class-holding-an-overload-fails-every-call-on-js` | js |
| `a-lambda-in-an-inherited-function-has-no-arm-row` | front, js, erlang |
| `a-function-reading-only-its-own-cell-is-numbered-as-a-closure` | front |
| `a-capturing-lambda-in-an-indexed-call-errors-on-js` | js, erlang |
| `an-overload-s-clauses-from-one-site-share-their-captures` | js, erlang, rust |
| `an-own-function-as-a-class-s-construction-arg` | js, erlang, rust |
| `a-request-to-an-instance-s-function-value-runs-the-file-s-lambda` | js, erlang, rust |
| `a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted` | js, erlang, rust? |
| `a-handed-out-private-function-called-from-outside-the-file-is-unhandled` | js, erlang, rust? |
| `a-class-s-handler-cell-written-by-a-lambda-it-passes-is-tested` | js, erlang?, rust? |
| `a-function-value-given-by-name-to-another-file-actor-errors` | js?, erlang?, rust? |
| `a-body-s-cell-written-by-a-local-function-passed-by-reference-is-tested` | erlang |
| `a-local-ref-cell-holding-a-lambda-written-calls-the-first-lambda` | front |
