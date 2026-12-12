---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-s-own-rest-param-doesn-t-build
---
# Rust: a lambda's own rest param doesn't build

Follow-up of `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target` (2026-12-09, its
post-merge review). Broken there before it, too.

```
@ownRest = {
  w = (...a) -> a[1]
  return w(1, "b")
}
```

js and erlang reply `['b']`. Rust doesn't build: `no field 'positional' on type 'BigInt'`.
`genRustLambdaArms` (src/codegen/rust/handlers.js) binds each param by position, a rest param as
one positional value read as an Integer, where a handler's and a private function's rest param
take the args whole (`genRustDestructureParams`, `genRustFnMethod`). A test on every target, as
`functions/reply_untyped_names.test.js` has for a handler's and a private function's.

## Done

On `t/rust-a-lambda-s-own-rest-param-doesn-t-build`.

- Rust (`genRustLambdaArms`): a lambda's rest param is the args whole, `BvObject::args(payload,
  None, true)` (its last map its named ones, as a handler's rest takes them), typed `Tuple`; it was
  read as one positional value. A reply's call of a lambda with a rest param isn't inlined by
  position (`inlineLocalCall`); it's called through its value. A call through a function value
  carries its named args, the last value a map of them (they were dropped).
- Erlang (`genParamDestructure`): a lambda's rest param took a named arg as a positional one (`a["k"]`
  was `null`): a rest takes named ones too, as on js.
- Tests on every target, `core_types/structure.test.js` ("a lambda's rest param"): by place,
  braced, by name.
- Filed (To Do): `rust-a-named-arg-to-a-lambda-given-to-an-inlined-function-is-dropped` (the
  inlined path binds a lambda's params by position, named ones dropped).

### Probed

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| `w = (...a) -> a[1]`, braced `a[0]` | rust / js, erlang | doesn't build / replies | replies |
| `w = (...a) -> a["k"]` given `k: "n"` | rust / erlang / js | doesn't build / `null` / replies | replies |
| a function value called with a named arg (`f(1, k: 2)`, the function inlined) | rust | `ex: error` | the same (filed) |

## Sent back from review (2026-12-09)

A regression on erlang, and the ticket's own shape still doesn't build on rust in a private
function. Probed by building and sending messages, `main` (8f20e393) beside the branch (a4e303f3):

```brevity
term P(x: Integer)
@termLast = {
  w = (...a) -> a[1]
  p P = w(1, P(x: 2))
  return p.x
}
@handlerTermLast = (...xs) -> {
  p P = xs[1]
  return p.x
}
@callHandler = { return @handlerTermLast(1, P(x: 3)) }
helper = () : Text -> {
  w = (...a) -> a[1]
  return w(1, "h")
}
@inPrivate = { return helper() }
@tupleLast = {
  w = (...a) -> a[1]
  t = (x: 5)
  return w(1, t)
}
```

| Shape | erlang `main` | erlang branch | rust `main` | rust branch |
|---|---|---|---|---|
| `termLast`: a term as a lambda's last rest arg | 2 | `ex: error` | doesn't build | doesn't build |
| `callHandler`: a term as a handler's last rest arg | 3 | `ex: error` | `null` | `null` |
| `inPrivate`: the ticket's shape in a private function | `'h'` | `'h'` | doesn't build | doesn't build (`no field 'positional' on type 'BigInt'`) |
| the ticket's shape in a class's function | `'k'` | `'k'` | doesn't build | `'k'` |
| `tupleLast`: a tuple as a lambda's last rest arg | `[{x: 5}]` | the same | doesn't build | `null` |

- Erlang: `named = !!rest || …` (`genParamDestructure`) makes a rest param take an untagged map in
  last place as the named args, so a term given last is swallowed. It hits a handler's rest too,
  not only a lambda's.
- Rust: a lambda's rest inside a private function still reads it as one positional value; a
  typed bind of the lambda's call (`p P = w(…)`) doesn't build either.
- `tupleLast` on js replies the runtime's object: `a-rest-param-replied-whole` (Queued) covers it.

Before readying again:
1. Erlang: a rest param takes named args only when the args have them (by the message's tags, or
   by the call's named args), never because the last positional value is a map. `termLast` and
   `callHandler` reply 2 and 3.
2. Rust: a lambda's rest param builds and replies in a private function, and with its call bound
   typed (`p P = w(…)`).
3. Rust: a term or tuple given last to a lambda's or a handler's rest replies it, not `null`.
4. Runtime tests on every target for each, beside the handler-level ones.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `an element of a lambda's rest param`
- `a term as a lambda's last rest arg`
- `a term as a rest param's last arg`
