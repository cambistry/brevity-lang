---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-returned-if-of-calls-of-several-values-fails-at-run-time
---
# A returned `if` of calls of several values fails at run time

A regression, found rechecking `one-answer-to-what-a-call-replies` on `main` (7be6f761),
2026-12-15. Its review table (2026-12-09) lists these as refused ("A reply's value has no type:
nothing gives one"); they now compile and fail when run: js "'_': the destructure got 2 values for
1", erlang `error`.

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
Box = *{ @pair = { return 5, 6 } }
```

| Shape |
|---|
| `fw = () -> { return other() }`, `fp = () -> { return pair() }`, `return if (n == 0) fp() else fw()` |
| `b = Box()`, `return if (n == 0) b.pair() else b.pair()` |
| `l = () -> { return 3, 4 }`, `return if (n == 0) l() else l()` |
| in a class's function: `K = *{ @run = (n Integer) -> { return if (n == 0) pair() else other() } }` |

Want: each replies its branch's values (a value that is a call passes its tuple on,
notes/every-name-is-typed-2026-12-08.md), as `one-answer-to-what-a-call-replies` asks; never a
form that compiles and fails at run time. Runtime tests on every target.

## Done

- `return if (c) f() else g()` is lowered to an `if` whose branches each return their call's
  whole reply (src/validate.js `lowerReturnedIfs`), but only when a branch called one of the
  actor's own functions known to reply several values. A local lambda's call (forwarding or not)
  and a call on an instance were left as one value: they fail at run time. A branch's call is
  also taken as several when the typer types it by a shape of more than one value, or of named
  ones (`l()`, `fp()`, `b.pair()`: `["Integer", "Integer"]`).
- The arity of a call's reply (src/return_shapes.js `returnShapes`): a reply of one value typed
  by a shape is that shape's values, as a spread of it is. A class's `return if (n == 0) pair()
  else other()` replies two, so `r, s = k.run(n)` compiles (it was refused: "returns 1
  positional value").
- Test: `__tests__/functions/forwarded_reply.test.js`, "a returned if of calls of several
  values…", every target: each of the ticket's four shapes, both branches where they differ.

### Probed

js, erlang and rust, `main` (2bfac507) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| `fw`/`fp` lambdas forwarding own calls, `return if … fp() else fw()` | js "'_': the destructure got 2 values for 1"; erlang, rust `error` | `[1, 2]` / `[3, 4]`, all three |
| `b = Box()`, `return if … b.pair() else b.pair()` | the same | `[5, 6]`, all three |
| `l = () -> { return 3, 4 }`, `return if … l() else l()` | the same | `[3, 4]`, all three |
| a class's `@run`, `return if … pair() else other()`, destructured by its caller | refused: "returns 1 positional value" | `[1, 2]` / `[3, 4]`, all three |
| `return if … pair() else other()` (own functions) | `[1, 2]` / `[3, 4]` | the same |
| `l = () -> 7`, `return if … l() else 8` | not run | typed `Integer`, not lowered (compiled, not run) |
