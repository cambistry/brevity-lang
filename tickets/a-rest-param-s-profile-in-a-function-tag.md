---
created: 2026-12-16
---
# Fix: a rest param's profile in a function's tag shows as one arg of `Anything`

Follow-up of `overloads-are-tuples-b-the-semantics`.

Problem: an overload's `%f` tag carries each clause's profile, but a clause with a rest param,
`else` among them (`(..._)`), shows as one arg of `Anything`:

```brevity
k = (0 -> "zero", else -> "other")
@ref = () -> &k
```

replies `ty: ['%f', { args: ['Integer'], re: ['Text'], writes: false }, { args: ['Anything'], re: ['Text'], writes: false }]`,
though `else` takes any args, of any number, or none. A call through the value, typed by the
first profile its args fit, reads it so too: `h = &k; h(true, 1)` fits no profile, and its type is
every clause's reply joined. A direct call (`k(true, 1)`) knows the rest and types right.

Expect: the tag and the function's type say a rest takes any args, of any number, or none. How they
say it is not decided.

## Work

- Decide how a signature form says "the args past these, any number" (`notes/opre-tagged-forms-2026-11-24.md`).
- The tag, the typer's function type and a service document carry it.

## Rechecked (2026-12-29, `main` 6e6837d42)

`main` the same on every target. How a signature says "the args past these, any number" is not decided, so
it's kept out of its group's merged tickets for them not to wait on it.
