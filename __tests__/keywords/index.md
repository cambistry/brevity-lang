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
- `as` clause: typed actor projection.
- `size`: size queries.
- `subscribe`: subscription behavior; `sub...` (`subscribe_quiet`): the first reply is the first change.

## LLM Rules

- Prefer documented examples from specific keyword docs where present.
- Treat `ref` as an operator/ref-cell topic; see `../operators/ref.md`.

## Documents

- [`over`](over.md)
- [`reduce`](reduce.md)
- [`as` clauses](self_as.md)
- [`ref`](../operators/ref.md)
