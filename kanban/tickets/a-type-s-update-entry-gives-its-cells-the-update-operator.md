---
created: 2026-11-29
---
# A type's `update` entry should give its cells the update operator

From the user, 2026-11-29.

```brevity
type T(Text) {
  update = (t T, …update_args) { … |> T }
}

t = *T("…")
t <| (update_params)
```

Want: an entry named `update` in a type's block, taking the value first and giving a `T` back,
is what the update operator, `<|`, does on a cell of the type: `t <| args` is
`t <- T.update(t, args)`,
as `x.name <- p` is the put of a `set` (`notes/type-views-get-and-put-2026-11-28.md`). Natively
supported: nothing else declared.

To settle before code:
- **The operator is the existing one, `<|`** (`UPDATE`, `src/lexer.js`; the user, 2026-11-29),
  today an actor's `update` (`$update`) and refused on a chain. No new token.
- **What follows the operator:** the entry's params after the value, written as a call's args
  (as `<-` takes a put's), or one parenthesized value.
- **`t = *T("…")`:** the cell made from a construction. Check it against the existing spellings
  of a cell (`t *T = T("…")`) before taking it as written.
- **Through a view:** whether `t.view <| args` updates a part through its put (the chain rules,
  `notes/type-view-chains-2026-11-29.md`), and on a `File[C]` (a versioned write).
- **The `update` checks**, as for `set`: takes the value first, gives the type back; a type
  without one refuses the operator.
