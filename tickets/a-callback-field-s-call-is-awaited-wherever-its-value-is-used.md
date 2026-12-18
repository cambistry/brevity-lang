---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-callback-field-s-call-is-awaited-wherever-its-value-is-used
---
# A callback field's call is awaited wherever its value is used

Follow-up of `a-function-field-built-here-holds-the-function-not-its-address`, from its second
review.

`markFunctionValues` (src/type_infer.js) marks a value used, so a callback field's call waits for
its reply, by a list of positions (`usedValues`): a reply's field, a call's arg, an operation's
operand. A position not on the list isn't awaited:

```brevity
term R(Integer, f: () -> (Integer))
own = { 5 }
@interp = {
  r = R(0, f: &own)
  return "#{r.f()}!"
}
@listElem = {
  r = R(0, f: &own)
  xs List[Integer] = [r.f(), 1]
  return xs
}
@inLambda = {
  r = R(0, f: &own)
  g = () -> { return r.f() + 1 }
  return g()
}
```

Each in a script of its own, that ticket's branch merged onto `main` 94caf540 (`main` alone can't
call through `R(0, f: &own)`):

| | js | erlang | rust |
|---|---|---|---|
| `interp` | `'5!'` | `'!'` | `ex: { go: 'as Integer: got null' }` |
| `listElem` | `[5, 1]` | `[null, 1]` | `ex: { go: 'as Integer: got null' }` |
| `inLambda` | `ex: { go: 'error' }` | the erlang generated doesn't compile | posts outward, `from: ':go:g'` |

Want: the rule the other way round. A call's value is used wherever it's written, except as a
statement of its own and as a bind's value (which each target's bind reads as the reply comes):
no list of positions to keep up. The three above reply `'5!'`, `[5, 1]` and `6` on every target.

Passing there already, on all three: a condition (`if (r.f() > 3)`, as a value and as a block's),
two calls in one expression, a nested arg, a field function taking an argument, in a private
function, several values replied, an untyped bind, the value passed on to another function.

Not probed: the same positions with a field filled by a caller's address; a `!` writer through a
field; a positional function field.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a callback field's call in an interpolation`
- `a callback field's call in a List element`
- `a callback field's call in a lambda`

## Done

On `t/a-callback-field-s-call-is-awaited-wherever-its-value-is-used`.

- `markFunctionValues` (src/type_infer.js) the other way round: a call (`FunctionCallExpr`,
  `DotCallExpr`) is marked a value wherever it's written, except as a statement of its own
  (`ExprStatement`) and as a bind's value (`Assign`, `TypedAssign`, `RefDecl`, `StateAssign`, a
  destructure's source), which each target's bind reads as the reply comes. The list of positions
  (`usedValues`) is gone.
- Tests on every target, `classes/packed_replies.test.js`: an interpolation's part (`'5!'`), a
  List's element (`[5, 1]`), in a lambda (`6`).

### Probed

| Shape | `main` (2bfac507) js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `"#{r.f()}!"` | `'5!'` / `'!'` / `as Integer: got null` | `'5!'`, all |
| `[r.f(), 1]` | `[5, 1]` / `[null, 1]` / `as Integer: got null` | `[5, 1]`, all |
| in a lambda, `r.f() + 1` | `6`, all (fixed on `main` since) | `6`, all |
| the positions passing before (a condition, two calls, a nested arg, a bind, the value passed on; `packed_replies`' other cases) | pass | pass |

Not probed (as the ticket): a field filled by a caller's address; a `!` writer through a field; a
positional function field.
