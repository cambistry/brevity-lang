---
created: 2026-12-06
---
# Investigate: constants in a type's block, and `@` for its public members and entries

From a discussion on 2026-12-06 about `[x Integer, y Integer] = [10, 20]` beside a type's
`[k K] = (v) -> …` entries.

A type's block holds functions only (`type-namespaces-settled-2026-11-27`: "a namespace has
nowhere to keep state"). An immutable constant isn't state, and a type may want constants.
Once a type's block can bind values, a list destructure and an entry look the same:

```brevity
type Grid(List[Text]) {
  [r Integer, c Integer] = (g Grid) -> …   \ an entry, two keys
  [r Integer, c Integer] = [1, 2]          \ a destructure, two constants
}
```

An entry's key can take any Object or tuple structure (`bracket-access-2026-11-30`: one key
"for now"; the parser's "'[…]' in a type's block takes one key" is the current limit, not a
rule). So every key's shape is also a list-destructure pattern, and only what follows `=`
tells the two forms apart. Actors avoid this because their entries are `@[k Text]`, so a
bare `[` is always a destructure.

Options:
- **Names only:** a type's block takes constants bound by name (`two = 2`, `a, b = …`) and no
  list destructure. It works, but the rule exists only to avoid the clash.
- **The actor rule (leaning):** `@` marks a type's public members, and `@[k K]` /
  `set @[k K]` its entries. A bare `[` is then always a destructure, in every block. It brings
  private members too: a constant or helper without `@` stays inside the type, rather than
  moving to file level as `type-namespaces-2026-11-25` says. It reverses that note's
  "a namespace, not an actor: no `@`" and its sameness with `Text` and `List`, which have no
  `@`. There are about 79 type blocks in tests, the board and opre.

To settle:
- Constants in a type's block: allowed? Pure expressions only? Read as `T.name`?
- `@` on a type's members and entries, or names-only binds.
- If `@`: what a member without `@` means (private to the type), and whether the core
  namespaces need any change.
- A line in `bracket-access` (or a later note) saying an entry's key takes any structure.
