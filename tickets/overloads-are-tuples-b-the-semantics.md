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

## Decide before building

- A condition head (`(t > 5) -> 3`) with mixed arities: allowed only where every clause has the
  same arity (always so under `|>`)? Leaning yes.
- Destructuring a named overload into its clauses (`a, b = fn`): refused, or allowed? Leaning
  refused.
- The `%f` tag's form for several profiles, designed beside the typed-tree values tickets.

## Blocked

Waits on tickets that must land first:
- `overloads-are-tuples-a-the-paren-syntax` (in Review again, 2026-12-16): the paren syntax this
  builds on.
- `typed-tree-rust-values-describe-themselves` (in WIP, another station): a value's runtime type,
  which mixed types in one process need (item 1). `typed-tree-js-values-describe-themselves` has
  landed (9bf06623).

And on one question a default can't settle:
- **The `%f` tag's form for several profiles** (item 4): the ticket has it designed beside the
  typed-tree values tickets. Options: a list of profiles after the tag,
  `["%f", { args: "Integer", re: "Text" }, { args: "Text", re: "Text" }]` (what `fnOf` already
  encodes: `['%f', ...signatures]`, src/type_enc.js), or one profile whose `args` is a union.
  Leaning the list: it keeps each clause's profile in order, which dispatch needs, and it's the
  encoding the compiler already has.

The other two have a default, to write in as decisions when this resumes unless the user says
otherwise: a condition head only where every clause has the same arity (always so under `|>`);
destructuring a named overload into its clauses refused.

Done: nothing yet; no branch. Stage A's Done section and its follow-ups
(`a-call-of-an-empty-overload-no-clause-is-appended-to-is-unhandled`,
`an-untyped-empty-overload-has-no-type`) bear on items 1 and 4. Next: once the tickets land and the
tag's form is answered, the worktree from `main`, then items 1 to 5 in order, each with runtime
tests on every target.
