---
created: 2026-12-31
branch: t/fix-a-call-form-on-a-cell-s-namespace-function-is-a-parse-error
---
# Fix: a call form on a cell's namespace function is a parse error

Follow-up of `a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors` (its review,
2026-12-31); `main` the same.

Problem: on a cell, `t.upper` is `Text.upper(t)` (notes/type-namespaces-settled-2026-11-27.md) and replies
`'A'`; written with parens it fails as a parse error that says nothing of what's wrong.

```brevity
t *Text = "a"
@go = { return t.upper() }
```

gives "Expected RBRACE, got LPAREN (line 2)".

Expect: whether `t.upper()` on a cell is the same call (parens optional on a zero-arity call,
notes/zero-arity-calls-2026-11-06.md) decided, and then compiled as `Text.upper(t)`, or refused naming the
form (`write 't.upper'`); a test of it.

## Done

- **Decided by the notes:** a call with no arguments may drop its parens wherever a call can appear, and `fn()` stays legal (notes/zero-arity-calls-2026-11-06.md). A read on a cell is a call of its type's function (notes/type-namespaces-settled-2026-11-27.md). So `t.upper()` is `t.upper`, and neither is refused.
- **`src/parser.js`:**
  - The cell branches (Text, GraphemeText, Blob, List, Map) read parens only when the function took args beyond the cell (`arity[0] > 1`). They now read them through one `cellCallArgs` wherever they're written. A function taking nothing more is called bare or with empty parens. A count written wrong is refused by name, as `'t.upper' takes 0 arguments, got 1`.
  - `sort` takes an optional function, so it had the same gap. `xs.sort(fn)` on a cell read only `xs`, then fell to a parse error. Reading the parens as a plain List method would have dropped the function and sorted in natural order. So a cell's sort now builds the node `List.sort` does (`sortNode`, shared), by a key or a comparator, and `xs.sort!(fn)` writes the cell.
  - A term's entries on a cell (`i.label()`, `i.bump!()`) already took both forms.
- **Test:** `__tests__/core_types/cell_call_forms.test.js`: `t.upper()`, `xs.size()`, `m.size()`, `xs.reverse!()`, a sort by a comparator and by a key, and `sort!` by a function, on js, erlang, rust and browser (12 pass). It also has two compile errors for a count written wrong. Front: 6048 pass. js: 5139 pass.

### Probed (js)

| form | main | branch |
|---|---|---|
| `t.upper()` | "Expected RBRACE, got LPAREN" | `"AB"` |
| `xs.reverse!()` | "Expected a line break or ';' after a statement, got LPAREN" | the cell reversed |
| `xs.size()`, `m.size()` | "Expected RBRACE, got LPAREN" | the size |
| `xs.sort((a, b) -> a > b)` | "Expected RBRACE, got LPAREN" | `[3,2,1]` |
| `t.upper(1)` | "Expected RBRACE, got LPAREN" | `'t.upper' takes 0 arguments, got 1` |
| `t.take()` | "Unexpected token in expression: RPAREN" | `'t.take' takes 1 argument, got 0` |
