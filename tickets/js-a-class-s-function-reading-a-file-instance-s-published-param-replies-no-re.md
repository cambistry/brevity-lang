---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-a-class-s-function-reading-a-file-instance-s-published-param-replies-no-re
---
# Js: a class's function reading a file instance's published param replies no `re`

Found reviewing `rust-an-if-of-an-instance-s-field-and-a-literal-doesn-t-build` (2026-12-18). On
`main` (2bfac507):

```brevity
Box = *(start Integer, @label: Text = "y") -> {
  @n *Integer = start
}
b = Box(1)
C = *() -->
  @plain = (c Boolean) -> b.label
  @pick = (c Boolean) -> if (c) b.label else "z"
end C
@viaPlain = (c Boolean) -> {
  return C().plain(c)
}
@viaPick = (c Boolean) -> {
  return C().pick(c)
}
```

Js replies `{ id, ty: 'Text', to: 'c' }` with no `re` for `viaPlain` and for `viaPick` sent `true`
(`viaPick` sent `false` replies `"z"`). Erlang and rust reply `"y"`.

## Want

- A class's function reading a file-level instance's published param replies its value on every
  target: bare, in an `if`, named.
- A runtime test, every target.

## Done

js generated `(await this.#outerRead("~b", 1)).label`: the outer actor's cell read gives the
instance, and the field was read off it as a property, `undefined`, so no `re`. A field read on an
instance an enclosing actor holds is a read sent to the instance (`#childSend`, made a child read),
as a call on it from the class already is (`b.get()`): src/codegen/javascript/expressions.js,
DotAccessExpr.

Test: `__tests__/classes/instance_replies.test.js`, "read in a class's function, of the file's
instance: its published param bare, in an if, named; its cell", every target.

### Probed

| Shape, in class `K`'s function, of the file's `b` | `main` js | branch js | erlang, rust |
|---|---|---|---|
| `b.label` as the function's value | no `re` | `"y"` | `"y"` both, unchanged |
| `if (c) b.label else "z"`, `true` / `false` | no `re` / `"z"` | `"y"` / `"z"` | unchanged |
| `return l: b.label` | `.label` read as a property | `{ l: "y" }` | unchanged |
| `return b.n` (its cell) | `.n` read as a property | `1` | unchanged |
| `b.get()` (a call), and `kb.label` of an instance the class holds (existing tests) | works | unchanged | unchanged |

Erlang and rust codegen aren't touched; the test runs on both.
