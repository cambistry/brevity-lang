---
created: 2027-01-01
children: the-type-forms-take-the-equals-prefix, the-front-end-gives-each-value-its-wire-head, the-tests-and-fixtures-write-heads-not-ty, js-writes-and-reads-a-value-s-head, erlang-writes-and-reads-a-value-s-head, rust-writes-and-reads-a-value-s-head
assigned: christohersmbp3
branch: t/wire-values-carry-their-types-in-their-heads
---
# Wire values should carry their types in their heads, with no `ty`

Today: a message carries its values' types in a `ty` field beside `op` or `re`
(`re: [2, 3], ty: ':Point'`, `op: { mash: [3, 4, { label: 'hi' }] }, ty: ['Integer', 'Integer', { label: 'Text' }]`),
and type forms lead with `%` (`%t`, `%or`, `%opt`, `%f`).

Expect: `notes/wire-values-carry-their-heads-2027-01-01.md`, on every target. Square brackets are a type frame:
- **A tuple of two or more is headed `"="`** (`["=", 1, 2]`); one slot is its value; scalars bare, a number's
  lexeme its kind.
- **Every other array is headed by its type:** a term by its name (`[":Point", 2, 3]`, never collapsed), a Blob
  or a Type by its own (`["Blob", "aGVs"]`, `["Type", "Integer"]`).
- **A container's head takes its element's type,** and its elements are then its operands:
  `[["List", "Integer"], 1, 2, 3]`, `[["List", ":Point"], [1, 2], [3, 4]]`; a Map's is its entry's, a tuple's
  slots' types, `[["Map", ["=", "Text", "Integer"]], ["a", 1]]`, `["Map", "="]` where none is given.
- **The head is the declared type,** decided statically; where a slot's type is a union or Anything, its value
  takes its own. A slot takes its type's subtypes (Integer < Decimal, Integer < Float).
- **A receiver is headed `"&"`:** a function value, an actor or a cell `["&", addr]`; an instance by its
  maker's value, `[["&", ":Box"], ":Box:1"]`, nesting. `#<…>` and Text's `\#<` escape go.
- **Type forms take `=` for `%`,** and a generic is its name then its one parameter: `["List", "Integer"]`,
  `["Map", ["=", "Text", "Integer"]]`; `=t` goes. The service document writes types and receivers alike.
- **The front end decides each head** (notes/codegen-decides-nothing-2026-12-22.md): each slot's on its tag,
  the program's table of what each name is (a term's definition, a scalar bare); each runtime writes and reads
  by them, and decides nothing.
- **`ty` is gone.**

Not in this pass: chains, the empty op (construction stays `{ "$new": … }`), a maker known only at run time,
a literal type, self's class `:*`, and Wire carrying one payload, an input tuple, in place of `op`.

Bears on `notes/messages-in-a-runtime-carry-values-as-held-2027-01-01.md`: inside one runtime a message
carries values as held, with no wire form, so heads are written and read only where a message crosses
the wire. Whichever lands first, the other keeps to it.

Worked with `/parent`: the children on this ticket's one branch, in order, landed together. The suite is red
between the tests' rewrite and the last runtime: each child's commit says which targets its port leaves.

Outside the repo: Tensile reads Wire, and breaks on the switch.
