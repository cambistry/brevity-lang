---
created: 2026-12-10
---
# A List's tag is its elements' types by position

**Folded into `a-one-slot-tuple-is-its-value-inside-each-runtime`** (the user, 2026-12-10): done
there, and closes with it.

The user, 2026-12-10, settling `a-one-slot-tuple-is-its-value-inside-each-runtime`'s live text tag:
- **No `%or` or `%and` in any `ty`,** within a file or between files. Those forms describe types in
  Brevity's notation and in service documents, not values.
- **A List's tag carries no content type, inside or on the wire:** `['%t', 'List', T]`, where `T`
  is its elements' types by position, a tuple. `[1, 2]` is `ty: ['%t', 'List', ['Integer',
  'Integer']]`; a mixed List `[1, "a"]` is `['%t', 'List', ['Integer', 'Text']]`.

The user, 2026-12-10, reviewing `a-one-slot-tuple-is-its-value-inside-each-runtime` (correcting the
spread form above, `['%t', 'List', 'Integer', 'Integer']`, which was mine):
- **A List's elements travel as a tuple, so one element is bare:** a List of one `[5]` is
  `re: 5, ty: ['%t', 'List', 'Integer']`. Its tag says it's a List.
- **The types slot is a tuple too:** two elements `['%t', 'List', ['Text', '&Text']]`, one
  `['%t', 'List', 'Integer']`. Live text's reply is `['%t', 'List', ['Text', '&Text']]`.
- An empty List: `re: []`, `ty: ['%t', 'List']` (default, no elements and no types; not confirmed).

Today a List's tag is its element type (`['%t', 'List', ['Integer']]`), a union for a mixed one
(`['%t', 'List', [['%or', 'Integer', 'Text']]]`, notes/opre-one-slot-tuple-2026-12-09.md, "Decided
in building it"), and a value in a union or `Anything` slot can be tagged with a `%or`.

Want:
1. Every target tags a List by its elements' types, by position, wherever a value is tagged: a
   message's `ty` (an arg, a reply, a publish), a test's and a report's expected reply.
2. No `ty` holds `%or` or `%and`: each value is tagged with its own type.
3. Reading a List tag: an element's type is its position's; a List param's element type is checked
   against each.
4. The note updated (a new dated note, superseding the List-tag lines of the 12-09 one).

Live text's reply took the spread form in that ticket (`['%t', 'List', 'Text', '&Text']`); it goes
to `['%t', 'List', ['Text', '&Text']]` here.
