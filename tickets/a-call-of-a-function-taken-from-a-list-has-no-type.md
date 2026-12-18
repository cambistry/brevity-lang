---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-of-a-function-taken-from-a-list-has-no-type
---
# A call of a function taken from a List has no type

Found working `rust-a-function-in-a-list-of-mixed-types-is-tagged-text`; the same on `main`
(11e08511).

```brevity
f = (x Integer) -> x * 2
@called = (n Integer) -> {
  xs = [&f, &f]
  g = List.at(xs, 1)
  r Integer = g(n)
  return r
}
```

"No type for this FunctionCallExpr (line 5)". `xs` is a `List[(Integer) -> (Integer)]`; `List.at`
of it is the function or null, and a call of `g` isn't typed from that.

Want: a call of a function value taken from a List typed by its signature (null ruled out first
if `List.at` gives `T | null`), called on every target, with a runtime test.

## Done

On `t/a-call-of-a-function-taken-from-a-list-has-no-type`.

- `List.at(xs, i)` and `xs[i]` give the function or null (`(Integer) -> (Integer) | null`): a call
  through it is refused until a guard rules null out, in the words a member call through a name
  that may be null gets (`'g' may be null, so a call through it is guarded: 'if (g) { … }'`,
  `src/typing.js`, where the callee's type is known; it was an internal "No type for this
  FunctionCallExpr"). Guarded (`if (g == null) { return … }`, `if (g) { … }`, `if (not g)`), the
  call is typed by the signature: typing narrows the name already.
- An untyped bind of a List (`xs = [&f, &h]`, `xs = [n, 7]`) is a List to `[]` (`src/type_namespaces.js`):
  its `xs[i]` is the List's `at`, as a typed bind's is. It was read as a tuple's slot: js
  `ex: error`, erlang `Xs_pos` unbound, rust `no field positional`, on `main`, any element type.
- Test on every target, `functions/function_from_list.test.js`: after an early exit, inside a
  guard by index, none at the index, an untyped List's element; the unguarded call refused.
- Filed (Exterminate): `rust-a-list-element-or-a-default-in-a-lambda-doesn-t-build` (`xs[0] ?? 0`
  in an inlined lambda, a typed List too, on `main`).

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `g = List.at(xs, 1)`, `g(n)` unguarded | "No type for this FunctionCallExpr", all | "'g' may be null…", all |
| `g = xs[1]`, `g(n)` unguarded | the same | the same |
| `if (g == null) { return 0 }`, then `g(n)` | compiles | `105`, all |
| `g = xs[0]`, `if (g) { return g(n) }` | compiles; `ex: error` / `Xs_pos` unbound / doesn't build | `10`, all |
| `if (not g) { return -1 }`, none at the index | (as above) | `-1`, all |
| `xs = [n, 7]`, `xs[1] ?? 0` in a handler | the same failures | `7`, all |
| the same in a lambda (`pick(n)`) | `ex: error` / unbound / doesn't build | `5` / `5` / doesn't build (filed; a typed List too on `main`) |
