---
created: 2026-12-17
---
# Fix: some compile errors are internal, name the wrong line, or point to the header

Found by `documentation-prose-accuracy` (2026-12-17), confirmed on `main` (d3d4e758).

Problem:

```brevity
@go = {
  t Text = "hello"
  result Text = t.upper
  return :result
}
```

gives "No type for this DotAccessExpr" (`src/validate.js`), where `t.upper()` gives the clear
"'t.upper(…)': a Text has no method 'upper'".

```brevity
xs *List[Integer] = [1]
@go = {
  n Integer = 1 + (0 >> xs)
  return :n
}
```

gives "No type for this BinaryExpr", an internal error too.

## Expect

- Each refused with an error naming what's wrong, as the call form is; or, where the form is the
  language's, compiled. Check what else reaches "No type for this …".
- A compile-error test of each.

## From `a-function-signature-mismatch-names-the-line-after-its-binding` (merged 2026-12-29)

_Fix: a function signature mismatch names the line after its binding_

Found working `a-lambda-in-a-cell-of-a-higher-order-function-type-is-refused` (2026-12-20), on
`main` (165220cf9) and that branch alike.

Problem:

```brevity
x Integer = 1

h *(Integer) -> (Integer) = (x Integer) : Text -> "a"
y Integer = 2
```

is refused, as it should be, but with "function signature mismatch: … (line 4)": the line of the
token after the binding, not the binding's (3). A one-line source says line 2. The check runs in
`src/parser.js` once the value is parsed (`checkFunctionSignature`, from the binding's `typeName`),
so the line appended is wherever parsing stands.

Expect: the binding's own line, with a test.

## From `compile-errors-still-send-dependencies-to-the-header` (merged 2026-12-29)

_Fix: compile errors still send dependencies to the header_

Problem: a dependency is declared with `use` now: a file header takes params only, and a header holding DI is refused (`syntax/file_singleton_header.test.js`). Some compile errors still point to the header:

- `src/validate.js:976`: `'<path>' (bound as '<name>') has no type — declare one in the header, or supply its document via options.remotes`. Reached by a bare `use Remote = "Remote"` with no document (`__tests__/services/dependency_injection.md`).
- `src/public_classes.js:127`: `'<alias>' in '<written>' isn't in the header`.
- `src/parser.js:7662` and `:7686`: `Multiple constructor headers are not allowed — combine all dependencies into a single … header`.

Expect: each names `use` (e.g. `declare its interface with 'use … as { … }'`), or goes, where the header form behind it is gone. Tests asserting these messages change with them.

Found in the correct-code-documentation pass.

## Merged from

- `a-function-signature-mismatch-names-the-line-after-its-binding`
- `compile-errors-still-send-dependencies-to-the-header`

Each holds its own history. Title before the merge: _Fix: a bare method on a Text local, and `>>` in an expression, give internal errors_.
