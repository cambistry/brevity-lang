---
created: 2026-12-29
children: fix-a-read-or-a-silent-call-on-an-actor-compiles-without-a-shape, fix-a-coercion-s-interface-is-read-by-another-syntax-at-file-and-class-level, a-grant-reaches-a-callee-known-by-value-or-by-its-document, a-term-field-typed-a-list-of-a-shape-compiles
branch: t/a-send-is-checked-against-its-shape
---
# A send should be checked against its shape

Today: a read, a silent call, a `*` param's sends, a coercion's interface at file and class level, a grant to a callee known by value, and a term field typed a List of a shape each get past the checks (notes/a-send-needs-a-shape-2026-12-29.md).

Expect: every send is checked against its shape where it is written, and each form is read by one syntax wherever it stands.

## Order

- `fix-a-read-or-a-silent-call-on-an-actor-compiles-without-a-shape`
- `fix-a-coercion-s-interface-is-read-by-another-syntax-at-file-and-class-level`
- `a-grant-reaches-a-callee-known-by-value-or-by-its-document`
- `a-term-field-typed-a-list-of-a-shape-compiles`

`fix-a-star-param-isn-t-checked-where-it-s-given` merged into `fix-a-read-or-a-silent-call-on-an-actor-compiles-without-a-shape` (2026-12-29).
