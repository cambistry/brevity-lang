---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/3d461e77622f4af0d0e9762c87af718e3144c986
---
# Unions, optionals and function types should use the tagged forms

Second of three implementing `notes/opre-tagged-forms-2026-11-24.md`. After
`type-encodings-are-built-and-read-in-one-module`; before
`generics-and-shapes-use-tagged-forms`.

Today: `{ '%or': [A, B] }`, `{ '%opt': T }`, `{ '%fn': [sig] }`, in service documents and in the
compiler's types. A function value's `ty` tag is already `['%f', sig]` (`functions-as-values-2026-11-27.md`),
so a function type has two spellings.

Want:
- A union is `['%or', A, B]`, its operands flat. A reply's union of shapes is
  `['%or', ['Integer'], ['Text']]`; a one-entry shape is the type alone
  (`-> Integer | Text` is `['%or', 'Integer', 'Text']`).
- An optional is `['%opt', T]`.
- A function type is `['%f', sig]`, the one spelling documents and `ty` share; an overloaded
  function is `['%f', sig1, sig2]`. A silent function is `['%f', { writes: true }]`.
- A document in the old forms is an error where it's read, with no message of its own.
- The hand-written documents (`dom_documents.js`, `opre/file.mjs`, `opre/dir.mjs`) and the tests
  expecting documents (about eight files under `__tests__/types/` and `__tests__/services/`)
  move to the new forms.
- `notes/opre-type-encoding-2026-11-21.md`'s header records that `%names` is superseded by
  `positional-type-fields-2026-11-26.md`.

Done when: no `%` form is a key anywhere but a generic's `%t` (the next ticket's), and the full
suite is green.

## Note (from type-encodings-are-built-and-read-in-one-module)

The board's own actor documents spell the forms by hand, outside `src/type_enc.js`:
`kanban/bv/system/{clock,git,process,station,terminal}.mjs` (7 uses: `%opt`, `%t`). They
weren't moved onto the constructors: the board's tests copy `kanban/` into a temporary tree
without `src/`, so an import of `src/type_enc.js` there fails. When the forms change, these
change with them (by hand, or with the tests copying `src/type_enc.js` as they copy
`kanban/station.mjs`).
