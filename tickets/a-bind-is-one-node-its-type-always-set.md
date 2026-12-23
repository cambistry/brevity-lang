---
created: 2026-12-18
assigned: Chriss-Mac-mini
---
# A bind is one node, its type always set

Every name is typed (notes/every-name-is-typed-2026-12-08.md; typed-tree-2026-12-09.md), but a
bind is two node kinds, `TypedAssign` and `Assign`, and the split is by the source text (a type
written or not), not by whether the name has one. It isn't even that consistently: in a body
`x = 5` is an `Assign`; at file level every bind is a `TypedAssign`, with `typeName: null` when
none was written (src/parser.js:4753). Code that reads the node kind as "typed" goes wrong: the
rebind check (`bindName`, src/validate.js:5056) took a file-level `g = 5`'s empty `typeNameEnc`
as its type, and `g = 5`, then `g = 6`, is "internal: 'g' was bound with no type"
(`a-value-bound-again-at-file-level-is-an-internal-error`, Exterminate, which can be fixed in
one line ahead of this).

Decided (the user, 2026-12-18): one `Assign`, always typed.

## Want

- **One node for a bind,** `Assign`: its type always set once the checks have run; whether it
  was written is a field (`declared: true`), since a written type is the declaration the value is
  checked against and errors are worded from it, and an inferred one comes from the value.
- The parser makes the one node, with the written type when there is one; the checks fill in the
  inferred type where none was written, before anything else reads it. Every check and every
  target reads one field, never empty; an empty one is refused at that one place.
- `TypedAssign` gone from src/ (about 310 references, and `Assign` about 220, in 47 files: the
  parser, validate, and the js, erlang and rust generators). AST field names stay structural
  (memory/compiler.md).
- No behaviour change: the full suite on every target, unchanged. The file-level rebind shapes
  (`g = 5`, `g = 6`; one read by a function between) as tests if the bug ticket hasn't added them.
