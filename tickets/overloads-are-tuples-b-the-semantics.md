---
created: 2026-12-15
---
# Overloads are tuples, Stage B: a clause group is an overload

Stage B of `overloads-are-tuples` (design: `notes/overloads-are-tuples-2026-12-15.md`, "Building
it"). After `overloads-are-tuples-a-the-paren-syntax`. Mixed types in one process wait on
`typed-tree-{js,erlang,rust}-values-describe-themselves`.

```brevity
val |> (
  0 -> "zero"
  (n Integer) -> "n"
  (s Text) -> "text"
  else -> "other"
)
```

Want:
1. A clause group lowers to a hidden named overload (`fn = c1; fn << c2 …`), not one `if` chain
   of fixed arity: mixed arities and types in one group.
2. `else` is `(..._)`: any args, any arity, or none; last.
3. A bare value entry is a clause of profile `()`: it answers the call with no args only.
4. An overload value's type: an ordered shape of profiles. A call through it typed by the first
   clause its arg types fit, a union for a union or `Anything`; assignable to a function-typed
   param when a clause takes its args; the `%f` wire tag carries every profile.
5. Calling a tuple of function values (`h = (&f, &g); h(1)`) tries its slots in order;
   destructuring still reads them as data.

Runtime tests on every target for each.

## Decided (2026-12-16, on unblocking)

- **The `%f` tag of several profiles is the list,** `["%f", sig1, sig2, …]`, each a clause's
  profile in order: settled in `notes/opre-tagged-forms-2026-11-24.md` ("More than one is an
  overloaded function") and the overloads note's item 4 ("carries the list of profiles"); it's
  what `fnOf` encodes (src/type_enc.js).
- **A condition head** (`(t > 5) -> 3`) only where every clause has the same arity (always so
  under `|>`): the default the ticket leaned to.
- **Destructuring a named overload into its clauses** (`a, b = fn`) is refused: the default the
  ticket leaned to.

The tickets it waited on have landed: `overloads-are-tuples-a-the-paren-syntax` (b713fdd8) and
`typed-tree-rust-values-describe-themselves`. Stage A's follow-ups
`a-call-of-an-empty-overload-no-clause-is-appended-to-is-unhandled` and
`an-untyped-empty-overload-has-no-type` bear on items 1 and 4.
