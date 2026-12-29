---
created: 2026-12-15
---
# Epic: an overload should be a tuple of clauses

Umbrella. Design: `notes/overloads-are-tuples-2026-12-15.md`, from
`overload-with-fn-lambda1-lambda2` (the user, 2026-12-15).

Expect: a function is its own one-clause overload, `fn << g` makes `(f, g)`, and a clause list is a
paren group:

```brevity
val |> (
  0 -> "zero"
  (n Integer) -> "n"
  (s Text) -> "text"
  else -> "other"
)
```

Each stage below becomes a ticket of its own when it's taken; this one closes when they're done.

## Stage A: the syntax, meaning unchanged

Expect: clause lists move from `[ … ]` to `( … )`; `[ … ]` is always a List, and calling one a type
error. The typed empty overload is `= ()`. All uses migrated in one piece (the note lists them);
generated code identical to `main`'s over the migrated tests. Turns two of the three internal errors
below into ordinary ones.

## Stage B: the semantics

Expect:

1. A clause group lowers to a hidden named overload: mixed arities and types. Mixed types in one
   process wait on `typed-tree-{js,erlang,rust}-values-describe-themselves`.
2. `else` is `(..._)`: any args, any arity, or none.
3. A bare value entry is a clause of profile `()`.
4. An overload value's type is an ordered shape of profiles: calls through it typed by the clause
   that fits, the `%f` wire tag carrying every profile.
5. Calling a tuple of function values tries its slots in order.

## Bugs on `main`, folded in

Problem: `No type for this FunctionCallExpr` (internal) for: a clause list whose clauses differ in
param type, called; `fn = [&f, &g]` called; a bare value entry in a list outside `|>`.

## Open (in the note)

A condition head's arity under mixed profiles; what an actor's positional clauses answer; `to` as
a chain prefix; destructuring a named overload; the term in errors ("clause list" or "overload").
