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
6. Errors and docs say "overload".

Runtime tests on every target for each.

## Decide before building

- A condition head (`(t > 5) -> 3`) with mixed arities: allowed only where every clause has the
  same arity (always so under `|>`)? Leaning yes.
- Destructuring a named overload into its clauses (`a, b = fn`): refused, or allowed? Leaning
  refused.
- The `%f` tag's form for several profiles, designed beside the typed-tree values tickets.
