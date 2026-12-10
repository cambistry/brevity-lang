---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-a-term-value-as-a-function-s-value-replies-its-in-memory-form
---
# js: a term value as a function's value replies its in-memory form

Found on `a-function-field-built-here-holds-the-function-not-its-address`.

```brevity
term Q(Integer, n: Integer)
@tail = { Q(0, n: 1) }
@bound = {
  q = Q(0, n: 1)
  q
}
@ret = { return Q(0, n: 1) }
```

`@ret` replies the wire form on every target: `re: [[0, { n: 1 }]]`, `ty: [':Q']`. On js, `@tail`
and `@bound` reply `re: [{ __type: ':Q', 0: 0, n: 1 }]`, the value as it's held. Erlang and rust
reply the wire form for all three.

Want: on js, a function's value that is a term value goes out in its wire form, as a `return` of
it does. Tests: the three above on every target.

## Done

- js: a function's tail value goes out by `wireValue`, as a `return`'s does, on both handler paths
  (src/codegen/javascript/classes.js); it took only a List's wire form, so a term's went out as
  held.
- The general path turned up three more, fixed here:
  - a reply forwarded from a guard (`if b { return m.make() }`): js `genPackedReturn` wires a
    forward of fields known as `genReBody` does; erlang `makeErlDispatchRet`'s spread likewise;
  - erlang, an `if`'s branch value (`if (b) Q(1, n: 1) else …`): `makeErlDispatchRet` wires a
    value as `erlTailReply` does, a call's left as its reply is;
  - erlang, a forwarded call on an instance (`{ m.make() }`): the instance's values come back
    held, and `forwardedSplat` wires each known field (one helper for both forward paths).
- `types/term_value_replies.test.js`, every target: the last line, a bound name, a `return`, an
  `if`'s branch, a class's function, a List of them, a class's from a guard.

## Sent back from review (2026-12-09)

A regression on js: a guard forwarding a call that replies a named term value emits code that
doesn't parse, so the file doesn't load.

```brevity
term Q(Integer, n: Integer)
Maker = *{ @make = () -> q: Q(2, n: 3) }
m = Maker()
@go = (b Boolean) -> {
  if b { return m.make() }
  return q: Q(0, n: 0)
}
```

The same with an own function in the instance's place (`mk = () -> q: Q(2, n: 3)`,
`if b { return mk() }`). Checked by parsing the js emitted, the branch merged onto `main`
94caf540; not run.

| | `main` | branch, merged |
|---|---|---|
| the guard's forward, above | js parses | js: `SyntaxError: Unexpected token ':'` |
| the same reply as the tail or by `return` (`@go = { m.make() }`, `@go = { return m.make() }`) | js: the same SyntaxError | the same |

The line emitted, an arrow function whose body is an object literal with no parens:

```js
re = ((_s) => { "q": _bv_to_wire(_s.named["q"]) })(BvObject.pack(asraw1_r__1));
```

`main` reaches it from a tail or `return` forward; `genPackedReturn` here sends a guard's forward
through the same path of `genReBody` (src/codegen/javascript/expressions.js).

Also left, on `main` as here: a handler's tail that is an own call goes out as held on js.

```brevity
f = () -> { Q(0, n: 1) }
@go = { f() }
```

js replies `re: [{ __type: ':Q', 0: 0, n: 1 }]`; erlang and rust `[[0, { n: 1 }]]`.
`@go = { return f() }` and `q Q = f()` then `q` are right on js on the branch.

Before readying again:

1. `genReBody`'s forward of named fields emits an expression that parses: the guard, tail and
   `return` forwards of a named term reply, of an instance's method and of an own function, go out
   in wire form (`re: [{ q: [2, { n: 3 }] }]`).
2. A handler's tail that is an own call goes out in wire form on js.
3. Tests for each in `__tests__/types/term_value_replies.test.js`, every target.
4. Refresh onto `main`, the full suite.


## Done after review (2026-12-09)

Rebased onto `main` edd1ede8 (the one-slot tuple): the tests take its forms (a lone value bare,
a lone arg bare, a named-only reply `[{ q: … }]`).

1. `genReBody`'s forward parenthesises its arrow's body (src/codegen/javascript/expressions.js),
   so a named-only reply's object literal parses: the guard, tail and `return` forwards of
   `q: Q(2, n: 3)`, of an instance's function and of an own function, go out
   `re: [{ q: [2, { n: 3 }] }]`, `ty: [{ q: ':Q' }]`.
2. js: a handler's tail goes out by `wireValue` whatever it is (src/codegen/javascript/classes.js,
   both handler paths). An own call's reply comes back as held: a term value, and a List of them,
   went out so.
3. `types/term_value_replies.test.js`, every target: a second script of the named forwards (seven
   steps), an own call's term and List tails.

### Probed

Runtime, js, erlang and rust, `main` edd1ede8 beside the branch.

| Shape | `main` | Branch |
|---|---|---|
| the review's named forwards: guard, tail, `return`; instance and own function | js: SyntaxError (tail, `return`); erlang, rust ok | ok, all |
| `@ownTail = { f() }`, a term value | js held | ok, all |
| `@ownListTail = { fl() }`, a List of them | js held | ok, all |
| a class's tail of its own call (`@t = { g() }`, via `m.t()`) | erlang held | ok, all |
| a lambda local's term value as the tail (`h = () -> …; h()`) | js held; rust doesn't build | js, erlang ok; rust doesn't build |
| `@go = { m.guard(true) }`, the class's guard forwarding `mq()` named | held, all | held, all |
| an own call's Integer tail | ok | ok |
| the js project | | 7268 pass |

Filed, at the top of To Do, gaps `main` has too:
`a-named-term-reply-forwarded-from-an-instance-s-guard-goes-out-held` (the `m.guard` row) and
`rust-a-lambda-local-s-term-value-as-a-handler-s-tail-doesn-t-build` (the lambda row's rust).
