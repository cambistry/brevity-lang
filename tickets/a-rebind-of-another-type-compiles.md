---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-rebind-of-another-type-compiles
---
# A rebind of another type compiles

Found on `a-bound-tuple-passed-to-a-shape-param-skips-the-check`. An untyped bind takes its value's
type, and a rebind keeps the type the name has (notes/untyped-binds-take-their-value-s-type-2026-12-02.md):
the name is then a typed bind of that type. A rebind to a value of another type isn't checked:

```brevity
@f = {
  a = 1
  a = "x"
  return a
}
@g = {
  o = (1, 2)
  o = (3, n: 4)
  return o
}
```

Both compile. `a Integer = 1` then `a = "x"` is the same case written out.

Want: a rebind is checked as a typed bind of the name's type is (`Cannot bind …`), on every target.

## Landing conflict (2026-12-08)

A landing (pro3) went red on 3 tests, nothing landed; the ticket is back in Review, unclaimed.

**The issue.** `acd5d0db` (on `main`, "A name bound above a line is what the line reads, a cell
of that name below or not") added a test in `__tests__/classes/init_order.test.js` that expects
this to compile:

```brevity
@body = {
  i = 3
  k Integer = i + 1
  i *Integer = 0
  return k: k
}
```

This branch's `checkCellNames` refuses it: "Cannot declare 'i' a cell — it's bound above, so use
a new name". The red tests are that test, presumably on js, erlang and rust. Both changes answered
the board's `splitPane` (`i = …` then `i *Integer = 0`): `acd5d0db` made the form compile, this
branch renames the board's `i` to `claimAt`.

**Decided (the user, 2026-12-08).** The form fails: declaring a cell of a name bound above is a
rebind to another kind of name. This branch's rule stands, and `acd5d0db`'s test is wrong.

**Sequence to land.**
1. `land.mjs` takes the branch from origin and rebases it onto `main` (no textual conflict).
2. In the worktree, change `acd5d0db`'s test ("a name bound above, read before a cell of that
   name below, is the binding above") to expect the refusal:
   `.toThrow("Cannot declare 'i' a cell — it's bound above, so use a new name")`, renamed for
   what it asserts. Check whether `acd5d0db`'s change to `src/init_order.js` still does anything
   the cell rule doesn't refuse first; drop it if not.
3. Commit, and land again with `--test "npm run test && npm run test:board"`: the branch
   changes `kanban/bv/__main__.bv`.

**Decided on review (the user, 2026-12-08), for follow-up tickets, not this one:**
- A destructure is a bind like any other: its names take their slots' types, and a rebind
  written as a destructure (`a = 1` then `a, b = "x", 2`) is checked.
- A first bind from a call types the name: `a = g()` then `a = 1` is checked.
- A rebind's change of type needs a new name: the rebind message offers that, not `as T`.
- See also `notes/every-name-is-typed-2026-12-08.md`.
