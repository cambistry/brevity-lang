---
created: 2026-12-30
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
