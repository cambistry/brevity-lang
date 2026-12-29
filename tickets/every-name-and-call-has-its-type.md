---
created: 2026-12-29
children: a-file-level-instance-made-by-a-function-types-its-calls-anything, a-file-level-call-bind-read-in-arithmetic-is-untyped, a-remote-class-s-param-read-gives-no-type-to-an-untyped-bind, a-silent-function-firing-itself-has-no-type, a-function-whose-value-is-a-js-grant-call-replies-nothing, rust-a-destructure-rebinding-a-name-is-an-internal-error, a-written-param-type-is-never-narrowed, a-reply-held-whole-is-typed-by-what-its-source-says, declared-marks-only-a-written-type-on-the-checks-binds, an-actor-s-key-opened-and-replied-bare-is-defined, a-bare-name-is-read-as-a-function-by-its-spelling-not-its-binding, an-overload-forwards-a-named-arg-by-its-key, fix-a-cell-a-class-block-inherits-written-in-an-if-block-is-refused, as-is-refused-in-a-cell-s-dot-call-args, list-is-not-defined-at-run-time, a-file-level-writer-written-as-an-expression-replying-a-writer-s-call-is-refused, a-cell-typed-to-a-writer-replying-self-silent-or-nothing-takes-no-lambda
---
# Every name and call should have its type

Today: the typer leaves some names and calls with no type, or types them by something other than what is written, and a few forms are read as another form.

Expect: every value is typed where it stands (notes/every-name-is-typed-2026-12-08.md), and a written type is the slot's.

## Order

The front end and js first, then erlang and rust (the user, 2026-12-29). The children are to be
consolidated so: a front-end and js ticket, then one a target, about five bugs in each.

## Where each fails

`front` is the front end's to fix, for every target. From probes on `main` (65bd5e8d3) and the
tickets' own tables; `?` is not checked.

| Bug | Where |
|---|---|
| `a-file-level-instance-made-by-a-function-types-its-calls-anything` | front |
| `a-file-level-call-bind-read-in-arithmetic-is-untyped` | front |
| `a-remote-class-s-param-read-gives-no-type-to-an-untyped-bind` | front |
| `a-silent-function-firing-itself-has-no-type` | front |
| `a-function-whose-value-is-a-js-grant-call-replies-nothing` | front |
| `rust-a-destructure-rebinding-a-name-is-an-internal-error` | rust |
| `a-written-param-type-is-never-narrowed` | front |
| `a-reply-held-whole-is-typed-by-what-its-source-says` | front |
| `declared-marks-only-a-written-type-on-the-checks-binds` | front |
| `an-actor-s-key-opened-and-replied-bare-is-defined` | front |
| `a-bare-name-is-read-as-a-function-by-its-spelling-not-its-binding` | front |
| `an-overload-forwards-a-named-arg-by-its-key` | front |
| `fix-a-cell-a-class-block-inherits-written-in-an-if-block-is-refused` | front |
| `as-is-refused-in-a-cell-s-dot-call-args` | front |
| `list-is-not-defined-at-run-time` | front |
| `a-file-level-writer-written-as-an-expression-replying-a-writer-s-call-is-refused` | front |
| `a-cell-typed-to-a-writer-replying-self-silent-or-nothing-takes-no-lambda` | front |
