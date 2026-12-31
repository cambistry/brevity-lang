---
created: 2026-12-29
children: a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch, in-the-page-a-call-isn-t-its-value, rust-a-local-function-s-reply-is-lost-or-doesn-t-build
commit: https://github.com/cambistry/brevity-lang/commit/e204a32feda89d00c497d4051085d0b5a8fe31c3
---
# A call used as a value should be its one value

Today: a call standing as an arg, an operand, a lambda's value or in markup can arrive as its whole reply, not its value, and a reply of several values can lose some.

Expect: the front end says whether a call is taken as one value or as its tuple, wherever it stands.

## Order

Its 12 open bugs were merged into these 3 (2026-12-29): the front end and js first, then erlang and rust. One was a service call's unchecked arg, and is merged into `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`.

| Ticket | Bugs merged | Where |
|---|---|---|
| `a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch` | 4 | front, js, erlang |
| `in-the-page-a-call-isn-t-its-value` | 4 | js, the page |
| `rust-a-local-function-s-reply-is-lost-or-doesn-t-build` | 5 | rust |

`a-call-s-reply-as-a-call-s-whole-args-is-not-spread-into-them` was merged in too (2026-12-29).
