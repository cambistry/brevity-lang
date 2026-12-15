---
created: 2026-12-15
---
# A condition refuses a nullable Boolean

Design: `notes/boolean-conditions-2026-12-15.md` (decided 2026-12-15, the user's). Found reviewing
`typed-tree-bindings-and-one-typing-pass`, whose typer types `mine = i >= 0 and List.at(claimOwn, i)`
`Boolean | null`.

Today (`notes/nullable-reads-2026-12-04.md`, "Not judged"): a `T?` in a condition or an
`and`/`or` operand takes a null as it is, a `Boolean?` included, `null` read as false.

Want: in a condition (`if (c)`, `if c { … }`, `repeat while c { … }`, an `and`/`or`/`not` operand):
- a `Boolean` is its truth; a `T?` of a `T` not Boolean is a presence test, narrowing a name, as
  today;
- a `Boolean?` is a compile error naming the three ways out:
  "'f' may be null or false: write 'f == true', 'f ?? false' or 'f != null'";
- written in place and bound to a name first, alike (the check reads `ty`);
- `and`, `or` and `not` give a `Boolean` always.

```brevity
f = List.at(flags, i)            \ f Boolean?
if (f) { … }                     \ refused
if (f == true) { … }             \ compiles
if (f != null) { … }             \ compiles; f a Boolean inside
b = List.first(boxes)            \ b Box?
if (b) { return b.who() }        \ compiles, as today
```

Also:
- The bv board: its `Boolean?` conditions resolved, at least `kanban/bv/__main__.bv` 208, 240, 241,
  245 and 1349 (`List.at(claimOwn, i)`, `claimStale`, `claimBlocked`): `== true`. Built and
  `--print`ed on js, erlang and rust, the same as before.
- Every other such condition in the suite's sources and fixtures.
- `LANGUAGE_OVERVIEW.md` and `notes/nullable-reads-2026-12-04.md`'s "Not judged" pointing to the
  new note.
- Tests on every target: each condition form refusing a `Boolean?`, in place and bound; each way
  out compiling and running; a `T?` presence test and its narrowing unchanged; `and`/`or`/`not`
  replying a `Boolean`.

Open (the note's): `Anything` in a condition; `not f` of a `Boolean?` (the note leans to refused).
Settle each with a default and say which in Done, or ask.

Waits on `typed-tree-bindings-and-one-typing-pass` landing: the check reads each operand's `ty`.
