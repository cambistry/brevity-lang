---
created: 2026-12-29
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-compiler-refuses-what-doesn-t-fit
children: a-value-that-doesn-t-fit-its-written-type-compiles, a-place-for-one-value-takes-several-or-none, a-call-s-args-are-checked-in-only-some-places, a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles, a-write-through-a-lambda-or-a-class-body-isn-t-counted, a-name-can-be-bound-to-something-else-after-it-s-bound, a-split-declaration-skips-its-type-and-order-checks, a-header-param-typed-by-a-type-its-own-body-declares-compiles, a-call-that-may-reply-none-or-a-list-spread-not-of-a-name-compiles-where-one-value-is-wanted, a-typed-bind-of-a-function-refuses-one-with-a-param-it-can-do-without, a-term-of-a-use-s-name-compiles
---
# The compiler should refuse what doesn't fit

Today: a value, a call or a name that breaks a rule compiles, because the check that would refuse it is skipped for some shapes or places.

Expect: each check reaches every place its rule covers, once, in the front end.

## Order

All of it is the front end's, for every target, so there is no js, erlang or rust ticket. Its 25 bugs
were merged into these eight (2026-12-29), each clearing by itself. The review of the eight left
three follow-ups (2026-12-29), added to the group.

| Ticket | Bugs merged |
|---|---|
| `a-value-that-doesn-t-fit-its-written-type-compiles` | 5 |
| `a-place-for-one-value-takes-several-or-none` | 3 |
| `a-call-s-args-are-checked-in-only-some-places` | 4 |
| `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles` | 6 |
| `a-write-through-a-lambda-or-a-class-body-isn-t-counted` | 2 |
| `a-name-can-be-bound-to-something-else-after-it-s-bound` | 3 |
| `a-split-declaration-skips-its-type-and-order-checks` | kept as it is |
| `a-header-param-typed-by-a-type-its-own-body-declares-compiles` | kept as it is |
| `a-call-that-may-reply-none-or-a-list-spread-not-of-a-name-compiles-where-one-value-is-wanted` | review follow-up (2026-12-29) |
| `a-typed-bind-of-a-function-refuses-one-with-a-param-it-can-do-without` | review follow-up (2026-12-29) |
| `a-term-of-a-use-s-name-compiles` | review follow-up (2026-12-29) |

## Branch

All eight children are worked on this ticket's branch, `t/the-compiler-refuses-what-doesn-t-fit`, one
after another, each readied to Review on it; they're accepted and landed together. Only this ticket
links the branch.
