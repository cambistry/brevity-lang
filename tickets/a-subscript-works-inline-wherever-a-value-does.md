---
created: 2026-12-01
---
# A subscript should work inline wherever a value does, on every receiver

Follow-up to `design-bracket-access` (`fd066943`, entry subscriptions `6f2b7393`), from review.
`__tests__/operators/brackets.test.js` and `actor_entries.test.js` cover the wire well, but the
inline operator only in its simplest shape: every read is bound first (`x T = c[k]`), every
receiver is a cell or a file-level actor, plus `c[k] <- v` and one chain (`board[i].label`).
`dir-of-c-is-a-keyed-collection-of-files` and `board.bv` use `tickets[slug]` in the shapes below.

## Bug

`d.c["k"]`, a subscript after a member, is a parse error: "Expected a line break or ';' after a
statement, got LBRACKET". Probed 2026-12-01, js:

```brevity
C = *{ @[key Text] = { return "x" } }
D = *{ @c = C() }
d = D()
@f = { x Text = d.c["k"]; return x }
```

## Untested

Each compiles on js (probed 2026-12-01); none is run. A runtime test of each, on js, erlang and
rust:

- **Receivers:** a List value, not a cell (`ys List[Integer] = [1, 2]; ys[0]`); a list literal
  (`[1, 2][0]`); a call's result (`mk()[1]`); a custom type held as a value, not a cell
  (`b Bag = Bag(["x"]); b[0]`); an actor in a local (`d = C(); d["k"]`); an actor param
  (`h = (d C) { d["k"] }`); an actor from another file (`use`); the actor's own entries
  (`self["k"]`), protected `[key]` and private `#[key]` read from inside.
- **Positions:** nested (`xs[xs[1]]`); `bag[5] ?? "d"` (why a missing key reads `null`); an
  operand (`(bag[0] ?? "") + "z"`); returned directly (`() -> bag[0]`); in interpolation
  (`"#{bag[0]}"`); an argument (`g(bag[1])`); a condition (`if (bag[0] == "a")`); and an actor's
  entry in the same positions (`"#{c["k"]}"`, `c["k"] ?? "d"`).

Follow `memory/testing.md`: fold the cases into a few scripts, one per describe.

Done when `d.c["k"]` parses and reads the entry, and every case above passes on js, erlang and
rust.

## Blocked

Waits on:
- `a-call-through-an-actor-s-member-fails` (Queued): `d.c["m"]` lowers to `d.c.at__("m")`, a call
  through a member, which fails on every target as `d.c.n()` does.
- `a-reply-of-a-call-goes-out-without-ty` (Exterminate): `return b[0]` (a type's entry, `Text |
  null`) replies with no `ty`; bound first (`x Text | null = b[0]`) it's tagged.
- The user (asked 2026-12-01): no spelling reads an actor's own protected `[key]` or private
  `#[key]` from inside (`self::["k"]`, `#["k"]` don't parse; `["k"]` is a list literal). Leaning:
  test the rest here, file `reading-an-actor-s-own-protected-and-private-entries` for the spelling
  (one option: inside, `self["k"]` reaches the most private, `self#["k"]` the private).

Done (WIP on `t/a-subscript-works-inline-wherever-a-value-does`; js: 15 of 17 pass, two blocked):
- `d.c["k"]` parses (`subscripts()` in `src/parser.js`, after every member).
- `src/type_namespaces.js`: `self[k]` calls the actor's `@at__`; a call's result is typed by
  `ownCallType` (`src/call_types.js`) so `mk()[1]` reads a List; a param or cell typed with a class
  of this file (`:~C` included, `ownNames`) calls its `@at__` as one made here does (`classTyped`);
  a member holding an actor reads its `@at__` (`memberClass`). `checkMethodCallArgs` skips entry
  reads (`entryKey`).
- `__tests__/operators/subscripts_inline.test.js`: two describes, receivers and positions.

Next: when the blockers land, `git rebase main`, run the two on js, then erlang and rust (not yet
run), full suite. Also filed from here: `a-list-literal-binds-to-a-scalar-typed-local`.
