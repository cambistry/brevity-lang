---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-untyped-empty-list-through-an-if-at-rest-is-refused
---
# An untyped empty `[]` through an `if` at rest should be refused

From `braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused`'s review
(2026-12-26); on `main` too. notes/map-and-collection-literals-2026-12-26.md, "How a collection
literal is typed".

Today: `src/empty_lists.js` doesn't check an `if`'s branches ("an `if`'s branch is typed by where
the `if` stands"), so where nothing types the place the `if` stands, an empty `[]` with no element
type compiles:

```brevity
@a = () -> v: if (true) [] else []        \ compiles: a reply with no declared type
@b = {
  x = if (true) [] else []                \ compiles: a bind with no written type
  return v: x
}
```

Want:
- An `if` at rest (bound with no written type, replied with no declared reply), its branches
  checked as the value they stand for: one whose every branch is an untyped empty `[]`, or holds
  one, refused, as `list = []` is.
- `x = if (c) [] else [1]` decided: typed by the other branch, or refused as `[[], [1]]` is.
- Under a typed slot, a declared reply or `as`, the same `if` compiles.
- `front` tests of each.

## Decisions

- `x = if (c) [] else [1]` is refused, as `[[], [1]]` is: an empty literal is typed only by its
  slot, param, declared reply or `as`, never by a neighbouring branch (the user, 2026-12-26).

## Done

- `untypedEmpty` (`src/empty_lists.js`) reads an `IfExpr` through each branch's value: an
  unbraced branch's, a braced one's last statement, a nested `if`'s; one typed by `as`
  (`[] as List[T]`) is typed. A `ParenExpr` is read through too. It runs where
  `refuseUntypedEmptyLists` checked already: a bind with no written type, a reply no header
  declares (a field or the whole value; a handler's, a file function's, a lambda's).
- An `if` with no `else` holding an empty `[]` is refused at rest, as its one branch is.
- The board held two such `if`s, now typed: `kanban/bv/view/carry.bv` (`keyedAt`'s lambda,
  `else [] as List[Integer]`) and `kanban/bv/__main__.bv` (`statuses List[Text] = if …`).
  `~/code/kulakanban`'s copy of `kanban/` needs the same two lines once this lands, or it
  won't build on this checkout's compiler.
- Tests: `__tests__/front/core_types/empty_list.test.js`, two describes (7 cases).
- No runtime test: the branch only refuses; every shape it compiles, `main` compiles alike.

### Probed

Compiled on js, erlang and rust, `main` beside the branch; each row agreed on all three.

| Shape | main | branch |
|---|---|---|
| `-> v: if (c) [] else []` | ok | refused |
| `-> v: if (c) [] else [1]` | ok | refused |
| `-> if (c) [] else [1]` (whole value) | ok | refused |
| `x = if (c) [] else []` | ok | refused |
| `x = if (c) [1] else []` | ok | refused |
| `x = if (c) [1] else if (c) [2] else []` | ok | refused |
| `x = if (c) [1] else { y = 1; [] }` | ok | refused |
| `x = if (c) [1] else { y = 1; [y] }` | ok | ok |
| `x = if (c) []` (no else) | ok | refused |
| `x = if (c) [[]] else [[1]]` | ok | refused |
| `x = if (c) [1] else [2]` | ok | ok |
| `x List[Integer] = if (c) [] else []` | ok | ok |
| `: (v: List[Integer]) -> v: if (c) [] else [1]` | ok | ok |
| `: List[Integer] -->` `return if (c) [] else [1]` | ok | ok |
| `(if (c) [] else [1]) as List[Integer]` | ok | ok |
| `if (c) [] as List[Integer] else [1]` | ok | ok |
| `g(if (c) [] else [1])`, `g` takes `List[Integer]` | ok | ok |
| lambda `f = () -> if (c) [] else [1]` | ok | refused |
| file function `g = (c) -> if (c) [] else [1]` | ok | refused |
| `(c Boolean) : List[Integer] -> if (c) [] else [1]` | ok (`origin/main`) | ok |


## Review note (2026-12-26)

Accepted with a note: fix these before landing.
1. `src/empty_lists.js` lines 9, 16 and 17: the comments escape their backticks (`` \`if\` ``); drop the backslashes.
2. `__tests__/front/core_types/empty_list.test.js`: test the Done section's no-`else` case (`x = if (c) []` refused at rest), and
   check `zs` in `@claimed` (`if (c) [] as List[Integer] else [1]`) as `ys` is checked.
