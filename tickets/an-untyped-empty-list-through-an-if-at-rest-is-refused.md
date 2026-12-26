---
created: 2026-12-26
blocked: design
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
  slot, param, declared reply or `as`, never by a neighbouring branch (the default the ticket
  named; to confirm).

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

## Blocked

Done and green, rebased onto `origin/main` 9c44387bc (front, js and board run there; the full
suite ran green on 5362ab18a but for the board's two `.bv` lines, since typed). Readying is
stopped: `review.mjs` can't bring `main` up to `origin/main`, because the main checkout holds an
uncommitted edit to `notes/map-and-collection-literals-2026-12-26.md` that overlaps 9c44387bc
(the user's). The edit looks like an earlier draft of what 9c44387bc pushed. It's the user's to
drop or keep; then `node kanban/review.mjs an-untyped-empty-list-through-an-if-at-rest-is-refused
--test "npm run test"` from the main checkout.
