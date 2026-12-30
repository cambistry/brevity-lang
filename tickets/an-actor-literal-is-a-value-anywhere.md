---
created: 2026-12-29
children: an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse, an-actor-literal-reads-a-body-s-cell-live, a-local-constructor-is-a-class-for-the-family-checks
---
# An actor literal should be a value anywhere

Today: an actor literal parses only where a constructor is bound by name (notes/an-actor-literal-is-a-value-anywhere-2026-12-22.md).

Expect: it parses after any arrow, reads a body's cell live, and a local constructor is a class for the family checks.

## Order

In this order: the later two follow the first's decisions 3 and 4. The first has a branch of its own: its work moves onto this one.

- `an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse`
- `an-actor-literal-reads-a-body-s-cell-live`
- `a-local-constructor-is-a-class-for-the-family-checks`
