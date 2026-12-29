---
created: 2026-12-06
---
# Investigate: constants in a type's block, and `@` for its public members and entries

From a discussion on 2026-12-06 about `[x Integer, y Integer] = [10, 20]` beside a type's
`[k K] = (v) -> …` entries.

Expect: as decided on 2026-12-07 (the last section). What stands between is how it got there.

Today (2026-12-06): a type's block holds functions only (`type-namespaces-settled-2026-11-27`: "a
namespace has nowhere to keep state"). An immutable constant isn't state, and a type may want
constants. Once a type's block can bind values, a list destructure and an entry look the same:

```brevity
type Grid(List[Text]) {
  [r Integer, c Integer] = (g Grid) -> …   \ an entry, two keys
  [r Integer, c Integer] = [1, 2]          \ a destructure, two constants
}
```

By design an entry's key can take any Object or tuple structure (`bracket-access-2026-11-30`: one key
"for now"; the parser's "'[…]' in a type's block takes one key" is today's limit, not a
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

## Leaning (the user, 2026-12-06)

A type's block is a regular singleton. That settles the ambiguity above and makes the
language more consistent:

- **Visibility, as in any actor** (`notes/private-names-lexical-2026-11-16.md`): `@name` is public
  (`T.name`), bare `name` reaches the block (protected; types don't inherit, so it's the block
  and its functions), `#name` is lexical. Private and protected members are welcome: a constant
  or helper the type's functions share belongs in the type, not at file level.
- **Entries:** `@[k K]` and `set @[k K]`, so a bare `[` is always a destructure. Unlike an actor's
  entry, whose key is Text (it names the entry on the wire), a type's key takes any structure.
- **Constants** are members: `@two = 2`, or private.
- **`self` is the type.** It answers `notes/type-patterns-2026-12-06.md`'s open "a word for a
  type's own name in its functions": `self(text)` builds a T in an expression and opens one in a
  param, as `T(text)` does, the way `class(20)` builds the running class. It works where the
  name doesn't: a function shared by `extend`, a renamed type, later a generic one (`T[X]`).
  `self(…)` means nothing in an actor today, so there's no clash. Inside a type's block nested
  in an actor, `self` is the type: its functions are pure and never reach the actor anyway.

```brevity
type T(Text) {
  @tag = (self(text)) -> "<#{text}>"
}
```

Still open:
- **State:** cells and `!` writers in a type's block. A regular singleton could hold them, but a
  type's functions are called from anywhere (from another file, as a message), so a stateful
  type becomes a shared actor that callers queue on. Leaning: constants yes, state decided apart.
- **A pattern param without parens,** `@tag = self(text) -> …`: needs a scan past the `)` for
  `->` (a call followed by `->` is otherwise never valid). Today it's `(self(text)) -> …`.
- **Core namespaces** (`Text`, `List`) are the runtime's: their members count as `@`, nothing to
  change for callers.
- **Migration:** about 79 type blocks across tests, the board and opre gain `@`.
- Once settled: update `type-patterns-2026-12-06.md` (its open question),
  `type-namespaces-settled-2026-11-27.md` ("functions only") and `type-namespaces-2026-11-25.md`
  ("no `@`").

## Decision (the user, 2026-12-07)

A type's block is a singleton, with a real address: `@` public, bare protected, `#` private,
`self` the type, a lone type pattern param without parens. Written up in
`notes/a-type-s-block-is-a-singleton-2026-12-07.md` (state stays open there). Tickets:
`a-type-s-block-is-a-singleton`, `self-in-a-type-s-block-is-the-type`,
`a-lone-type-pattern-param-takes-no-parens`, `an-entry-key-takes-any-structure`.
