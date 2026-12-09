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
