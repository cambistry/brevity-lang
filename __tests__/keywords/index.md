# Keywords

LLM orientation: this directory covers language-level control and data-flow
forms. The tests are broader than the markdown docs, so use this index as a map
before generating keyword examples.

## Tested Keywords / Forms

- `catch`: labeled non-local exits, value-carrying exits, nested labels, block
  labels, and compile errors for label misuse.
- `if`: conditional expressions and blocks.
- `over`: list mapping.
- `reduce`: list folding.
- `repeat while` / `repeat until`: loop forms.
- `as` clause: typed actor projection (`self_as`); `as` on a call's arg, a cell write's
  value, a subscript's key and a loop condition's operand (`as_in_args`,
  `as_in_writes_keys_and_conditions`).
- `size`: size queries.
- `subscribe`: subscription behavior; `sub...` (`subscribe_quiet`): the first reply is the first change.
- reactive reads: while a function answers a `$sub`, each read it makes goes out as a `$sub`
  (`reactive_reads.test.js`).
- `once`: `once(expr)` and a function declared `-> once { … }` read as they are, whoever asked:
  a cell read only there isn't followed, and a read goes out plain. A `$sub` or `$sub.` to a
  `-> once` function is unhandled (`once.test.js`).

```brevity
@scaled = { total * once(rate) }          \ follows total; takes rate as it is
@fixed = (k Integer) -> once {            \ a $sub to it is unhandled
  v Integer = Svc.s.add(k, by: rate)
  return v
}
```

## LLM Rules

- Prefer documented examples from specific keyword docs where present.
- Treat `ref` as an operator/ref-cell topic; see `../operators/ref.md`.

## Documents

- [`over`](over.md)
- [`reduce`](reduce.md)
- [`as` clauses](self_as.md)
- [`ref`](../operators/ref.md)
