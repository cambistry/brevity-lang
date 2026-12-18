---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-overload-piped-inside-another-overload-s-clause-fails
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

## Done

On `t/an-overload-piped-inside-another-overload-s-clause-fails`: a test-only branch.

- `main` (2bfac507) replies on every target: fixed, with its test (`clause_lists.test.js`, "in a
  clause's body, another", `@nested`), by 6381c6930 ("An overload is a group of functions, typed
  by its clauses"). The called form the ticket names had no test: `@nestedCall`, a clause calling
  a file overload (`count(m)`), added to that case, every target.

### Probed

On `main` (2bfac507), which the branch adds only a test to; js, erlang, rust built and run, sent
`0`, `1`, `5`:

| Shape | Reply, every target |
|---|---|
| `n \|> (0 -> "z", (m Integer) -> m \|> (1 -> "one", else -> "many"))` (the ticket's) | `"z"`, `"one"`, `"many"`, `ty: 'Text'` |
| a clause calling an overload, `(m Integer) -> count(m)` | the same |
| a braced clause body, `{ return m \|> (…) }` | the same |
| in a private function, its call replied | the same |
