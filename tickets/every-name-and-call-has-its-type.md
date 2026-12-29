---
created: 2026-12-29
children: a-call-s-reply-doesn-t-give-its-type-everywhere-it-s-read, a-bind-or-a-param-carries-a-type-nobody-wrote, a-name-is-taken-for-another-of-its-spelling, a-form-is-refused-in-one-place-and-taken-in-another, a-reply-held-whole-is-typed-by-what-its-source-says, rust-a-destructure-rebinding-a-name-is-an-internal-error
assigned: christohersmbp3
commit: https://github.com/cambistry/brevity-lang/compare/main...t/every-name-and-call-has-its-type
---
# Every name and call should have its type

Today: the typer leaves some names and calls with no type, or types them by something other than what is written, and a few forms are read as another form.

Expect: every value is typed where it stands (notes/every-name-is-typed-2026-12-08.md), and a written type is the slot's.

## Order

Its 16 bugs were merged into these six (2026-12-29), each clearing by itself: the front end's first, for
every target, then the one that is rust's alone. None is erlang's.

| Ticket | Bugs merged | Where |
|---|---|---|
| `a-call-s-reply-doesn-t-give-its-type-everywhere-it-s-read` | 4 | front |
| `a-bind-or-a-param-carries-a-type-nobody-wrote` | 2 | front |
| `a-name-is-taken-for-another-of-its-spelling` | 3 | front |
| `a-form-is-refused-in-one-place-and-taken-in-another` | 5 | front |
| `a-reply-held-whole-is-typed-by-what-its-source-says` | kept as it is | front, and rust codegen |
| `rust-a-destructure-rebinding-a-name-is-an-internal-error` | kept as it is | rust |

## Branch

Every child is worked on this ticket's branch, `t/every-name-and-call-has-its-type`, one commit each, and
they land together. Only this ticket links it.
