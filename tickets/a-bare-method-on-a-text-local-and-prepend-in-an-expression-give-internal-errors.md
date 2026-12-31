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

## Done

On `t/parse-errors-and-diagnostics-say-what-is-wrong`, commit edf374d6c.

- `t.upper` on a Text: "'t.upper': a Text has no field 'upper' (line 3)". The typer's untyped
  record holds its node; validate's last report names a dot read's missing field when its object
  is typed, and takes a line from the node's parts. A List's `xs.size` is a form and is untouched,
  so the check is there, not on "a built-in value".
- `1 + (0 >> xs)`: "'0 >> xs' prepends to a cell, as a statement of its own: it gives no value
  (line 3)", from `src/prepends.js`, before typing. A statement onto no cell (`0 >> ys`) was
  refused already, as a value nothing uses; a chain onto a cell still desugars.
- The signature mismatch names the cell's line: `AST.refDecl` is located at its name's token
  (the nearest that starts a line), and `check`/`checkValue` append it. On `main` the message had
  no line at all (it moved to validate). A tuple bound to a cell gains its line too
  (`one_value_places`).
- `use Remote = "Remote"` with no type: "declare its interface with 'use … as { … }'";
  `x Foo::Bar = 1`: "'Foo' in 'Foo::Bar' isn't a 'use' name"; two headers: "A file has one
  header: its params, in a single '( params ) -> *{ body }'" (the parser's stale DI comment
  goes).
- Tests (front): `operators/prepend`, `core_types/list_validation`, `functions/higher_order_cells`,
  `classes/dependency_injection`, `core_types/one_value_places`.

### Probed

| What | Result |
|---|---|
| the new and changed front tests without the src change | 8 fail |
| front project | 6000 passed |
| js project | 5102 passed |
| two file headers (`(n Integer) -> *{…}` twice) | refused earlier, by the body rule: the header message wasn't reached |

Not done: "what else reaches 'No type for this …'" beyond a dot read; other untyped kinds keep
the generic message.

## Sent back from review (2026-12-31)

Reviewed at edf374d6c. The prepend, the signature's line, the `use` and header messages are right; a
field read is refused saying so only where a typed bind holds it, and "what else reaches 'No type for
this …'" (the Expect) wasn't done: an index of a scalar still reaches it.

```brevity
@go = {
  t Text = "a"
  return t.upper
}
```

| Shape | main | branch |
|---|---|---|
| `r Text = t.upper` | No type for this DotAccessExpr | `'t.upper': a Text has no field 'upper' (line 3)` |
| `return t.upper` | `A reply's value has no type: nothing gives one. Write it: 'v T = …', then reply v` | the same |
| `r = t.upper.lower` | `'r' needs a type: nothing gives its value one. Write it: 'r T = …'` | the same |
| `r Text = t[0]` (`t Text`) | No type for this IndexExpr | `No type for this IndexExpr (line 3)` |
| `r Integer = n[0]`, `r Boolean = b[0]` | No type for this IndexExpr | the same, with its line |
| `p[0]` on a term, `k[0]` on an instance | `'p[…]': 'P' has no '@[…]'` | the same |

1. A read of a field the value hasn't is refused naming it wherever it stands: a reply, an untyped
   bind, an arg, not only a typed bind. That refusal comes before the "needs a type" checks.
2. An index of a value with no `[]` (a Text, an Integer, a Boolean) is refused saying so, as a term's is.
3. Look again for what else reaches "No type for this …", and name each found, refused or filed.
4. A front test of each.
