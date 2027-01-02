---
created: 2026-12-30
blocked: design
---
# Fix: a line-delimited list or tuple takes an entry that isn't alone on its line

The user, 2026-12-30, from the review of
`fix-a-pipe-s-condition-clause-beside-a-send-to-an-instance-fails-as-it-runs`: a list or tuple delimited by
line breaks has each of its entries alone on a line.

Problem: each of these compiles on `main` (748ed2e87), its first entry beside the opening bracket and the
next a line below, with no comma between them.

```brevity
D = (n Integer) -> *{ @a = { return n } }
@piped = (k Integer) -> {
  d D = D(k)
  r Integer = d |> ((k > 5) -> 0
    (y D) -> y.a())
  return r
}
h = ((0) -> "z"
  (m Integer) -> "n")
g = (a Integer, b Integer) -> a + b
@args = { return g(1
  2) }
@pair = { return (1
  2) }
@list = {
  xs List[Integer] = [1
    2]
  return xs
}
```

Two entries on one line of a line-delimited list are already refused (`[` then `1 2` then `3`: "Expected ','
between list elements").

Expect: an entry not alone on its line, in a group whose entries a line break divides, is a compile error
where it stands, in every bracketed group: a list, a tuple, a call's args, a clause group, a param list. With a
comma, the group is comma-delimited and the same lines are valid:

```brevity
  r Integer = d |> ((k > 5) -> 0,
    (y D) -> y.a())
```

and so is each entry alone:

```brevity
  r Integer = d |> (
    (k > 5) -> 0
    (y D) -> y.a()
  )
```

Decide:
- Whether the closing bracket may stand on the last entry's line (`    2]`) in a line-delimited group.
- Whether a group mixing the two (`[1, 2` then `3]`) is an error.

Change: `__tests__/functions/clauses_taking_an_instance.test.js` (on
`t/a-held-actor-is-reached-wherever-it-is-held`) writes `@piped` in the refused form; it takes the comma or one
clause a line.

Tests: `front` tests of the refusal in each group, and of the comma and one-a-line forms compiling. State the
rule, not a list of spellings (memory/testing.md).

## Blocked

Waits on the user's answer to the ticket's first Decide. Its second is answered: notes/commas-or-line-breaks-2026-12-29.md refuses a mixed group (`[1, 2` then `3]`), and the parser already does (src/parser.js `listItems`, "Expected ',' at the end of the line").

**Question:** in a group whose entries a line break divides, may the closing bracket stand on the last entry's line (`    2]`, `    (y D) -> y.a())`)?
- **A (leaning):** no. Each entry stands alone on its line, the brackets included: `[1` then `2]` is refused at both ends, and the one-a-line form is `[` / `1` / `2` / `]`. One rule, the same at the opener and the closer.
- **B:** yes. Only the opener must end its line, and `[` / `1` / `2]` is valid. It's closer to how much of the code and tests write a clause group, and it's still unambiguous.

Either way, an entry beside the opening bracket (`[1` then `2`) is refused, as the ticket says.

**Done:** nothing on a branch. **Next:** in `listItems`, once a group's separator is line breaks, refuse an entry on the opener's line (and under A, a closer on the last entry's line), in one place for every bracketed group. Fix the tests and docs that write the refused form, including `clauses_taking_an_instance.test.js` on `t/a-held-actor-is-reached-wherever-it-is-held`, then write the `front` tests the ticket names.
