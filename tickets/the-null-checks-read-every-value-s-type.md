---
created: 2026-12-13
---
# The null checks should read every value's type

Today: `checkNullGuards` and `checkNullableUses` (src/validate.js) walk each function with
`walkGuarded`, its own scope of the names whose type is written (params, typed binds, cells) and its
own null narrowing.

Expect: read from the typer's `ty` (src/typing.js, which narrows after `x == null`, `x != null`, `if
(x)`, `not x` and an early exit), they become one check and `walkGuarded` goes.

Decide: it was tried in `typed-tree-bindings-and-one-typing-pass` and backed out: every value typed,
the check refuses programs it never saw, each a decision of its own:

1. **A typed read of a missing File.** `File[Lines]`'s read lowers to
   `file1_text, file1_version = columns.read()`, then `Lines(file1_text)`. `read` replies
   `Text | null` (opre/file.mjs), so the construction's arg may be null. What does a `File[C]`
   whose file doesn't exist read as: null, a failure, or C's default? (`services/file_views`,
   `dir_views`, `dir_in_a_class`.)
2. **A chain through an entry.** `board[i].label` lowers to `Meta__label(<entry>)`, the entry
   `Meta | null` ("a missing entry reads null", notes/bracket-access-2026-11-30.md). Is a chain
   through an entry guarded, as a call through any value that may be null is?
   (`operators/brackets`.)
3. **A block's constant from a destructure.** `x Integer = …` of a type block's member bound by a
   destructure reads `Integer | null`. (`types/type_block_members`.)
4. **Order.** Today `checkNullGuards` runs before the typer (src/validate.js, after `lowerPointerWrites`).
   After it, another check's message comes first in `classes/pointer_cells.test.js` ("'@peer' may
   be null…" today; "'@g!' never writes…" after).

Done when: one null check reads `ty`, `walkGuarded` is deleted, each case above decided and tested.
