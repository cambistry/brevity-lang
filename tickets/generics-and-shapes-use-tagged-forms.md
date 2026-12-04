---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/895e5f05595aae6d7a7f6d55a1c6bafd5e9f2d7d
---
# Generics and anonymous shapes should use the tagged forms, in documents and on the wire

Third of three implementing `notes/opre-tagged-forms-2026-11-24.md`. After
`unions-optionals-and-functions-use-tagged-forms`.

Today:
- A generic is its parameters closed by a `%t` entry: `[['Integer'], { '%t': 'List' }]`, where
  the inner array means "any number of".
- An anonymous shape `(Text, n: Integer)` is `['Text', { n: 'Integer', '%t': 'Object' }]`.
- A generic value's `ty` tag on the wire is Brevity notation in a string: `ty: ['List[Text]']`
  (`__tests__/types/type_list_fields.test.js:76`), on every target.

Want:
- A generic is `['%t', name, entries]`, its parameters one entry list:
  `['%t', ':Pair', ['Integer', 'Text']]`, `['%t', ':Tagged', [{ target: 'Text' }]]`. A List's
  parameter is its element type: `['%t', 'List', ['Integer']]`. "Any number of" is retired.
- An anonymous shape is its entry list: `['Text', { n: 'Integer' }]`.
- A generic value's `ty` tag is its tagged form (decided 2026-12-02, the user):
  `ty: [['%t', 'List', ['Text']]]`. Each target writes it and matches it: JS `_bv_type_name` and
  `_matchTypes`, Erlang's tag checks, Rust's `tag_matches`.

A plain array now means an anonymous shape wherever an entry list is read, so every reader of
an entry list is checked, not swapped.

Decide, if it comes up: several List parameters as an implicit union (open in the note). Default:
not supported; a List of either is `['%t', 'List', [['%or', 'Integer', 'Text']]]`.

Done when: no `%t` key remains, no `ty` holds Brevity notation, the note records the forms as
implemented, and the full suite is green.
