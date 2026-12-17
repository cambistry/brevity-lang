---
created: 2026-12-16
---
# An overload piped inside another overload's clause fails at run time

Found reviewing `overloads-are-tuples-a-the-paren-syntax`. The same on `main`'s bracket form.

```brevity
@go = (n Integer) -> n |> (0 -> "z", (m Integer) -> m |> (1 -> "one", else -> "many"))
```

Sent `5` (`op: [[5], 'go'], ty: 'Integer'`): js replies `ex: { go: "error" }`; `main`'s
`n |> [0 -> "z", (m Integer) -> m |> [1 -> "one", else -> "many"]]` the same. Sent `0`, `"z"`.
A lone function piped in a clause works: `(m Integer) -> m |> ((k Integer) -> "k")`.

## Work

- An overload in a clause's body, piped or called, replies on every target: `"many"`, `"one"`.
- A runtime test, every target, beside the overload tests in `__tests__/functions/clause_lists.test.js`.
