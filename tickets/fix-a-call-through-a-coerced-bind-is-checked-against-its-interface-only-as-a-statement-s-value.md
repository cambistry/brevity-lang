---
created: 2026-12-31
branch: t/fix-a-call-through-a-coerced-bind-is-checked-against-its-interface-only-as-a-statement-s-value
---
# Fix: a call through a coerced bind is checked against its interface only as a statement's value

From the review of `fix-a-coercion-s-interface-is-read-by-another-syntax-at-file-and-class-level`
(2026-12-31). On `main` (748ed2e87) and `t/a-send-is-checked-against-its-shape` alike.

Problem: src/validate.js checks a call's args against a coerced bind's interface ("A call through a
coerced bind, checked against its interface") only where the call is an Assign's value, an
ExprStatement or a destructure's source. In a `return`, or inside an expression, an arg of the wrong
type compiles, in a body, at file level and at class level.

```brevity
pass = (x Anything) -> x
fl = pass(5) as { get (key: Text) -> (Integer) }
K = (inner Anything) -> *{
  d = inner as { get (key: Text) -> (Integer) }
  @k = { return d.get(key: 4) + 1 }
}
@body = {
  x = pass(5) as { get (key: Text) -> (Integer) }
  return x.get(key: 4)
}
@file = { return fl.get(key: 4) }
```

Each compiles; `:v Text = x.get(key: 4)` is refused: `Type mismatch: cast 'x' constrains 'get' param
'key' to 'Text', but got 'Integer'`.

Expect: every call through a coerced bind is checked against its interface wherever it stands, a
positional arg too, by the call's typing (src/typing.js), not a statement walk.

Tests: a `front` test of each place in `front/types/coercion_interface`.

## Done

Commit a02ddc53c on `t/fix-a-call-through-a-coerced-bind-is-checked-against-its-interface-only-as-a-statement-s-value`.

- **Cause:** src/validate.js checked a coerced bind's call against its interface in a walk of statements, reaching only an Assign's value, an ExprStatement or a destructure's source, and only a named arg.
- **Fix:** the typer checks it where it types the call (src/typing.js `send`, the document branch; `argsFit`): through a bind coerced to an interface (a `ServiceCoercion` of no constructor params, or a bind with an `interfaceDoc`), each arg, named or positional, paired with its param as `args` pairs them, must be `assignable` to it. The same message, with the line; a positional param is named by its place (`param 1`). A `use … as { … }` dependency is left to its document's signatures, which already check it with their own errors. The statement walk and its `coercionConstraints`, threaded through `validateBody`, are gone.
- **Test:** `__tests__/front/types/coercion_interface.front.test.js`: a return in a body, a positional arg inside an expression, file level, class level, and a well-typed call.
- **Filed:** `fix-a-coerced-bind-s-reply-is-read-as-a-value-named-by-its-type` (Exterminate): at file and class level `-> (Integer)` types the reply `(Integer: Anything)`, so the ticket's `d.get(key: 4) + 1` and a lone `return fl.get(…)` fail for that. The tests place those calls where the reply needn't be a number (`pass(fl.get(key: 4))`, `[d.get(key: 4)]`).

### Probed

| Case | Result |
|---|---|
| `return x.get(key: 4) + 1` in a body | `cast 'x' constrains '@get' param 'key' to 'Text', but got 'Integer' (line 9)` |
| `return pass(y.get(4))`, positional | `… param 1 …` |
| `@file = { return pass(fl.get(key: 4)) }` | `cast 'fl' …` |
| class `K`'s `@k`, `d.get(key: 4)` | `cast 'd' …` |
| `v Integer = fl.get(key: "a")`, `y.get("a") + 1` | compile |
| `use Svc = … as { put! (Text) => () }`, a wrong arg | its document's error, as before (front `wrong_type_given`, `tuple_slots`) |
| front, js in full, shuffled | 6053, 5136 passed |
