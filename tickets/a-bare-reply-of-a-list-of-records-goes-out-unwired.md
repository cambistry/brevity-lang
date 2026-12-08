---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/commit/3c4de8c51d80779c4937de1daf88b7cc453317bc
---
# A bare reply of a List of records goes out unwired (rust; js from an instance)

Found on `fix-a-call-s-list-of-records-in-a-tuple-field-replies-null`.

```brevity
type Entry(key: Text, time: Integer)
Box = *(start Integer) -> {
  @es *List[Entry] = [Entry(key: "a", time: start)]
  @get = { @es }
}
b = Box(1)
mine *List[Entry] = [Entry(key: "m", time: 2)]
@bareGet = { b.get() }
@fileBare = { mine }
```

The wire form of the reply is `re: [[[{ key: 'a', time: 1 }]]]`, `ty: [['%t', 'List', [':Entry']]]`
(erlang, and js's `@fileBare`). Rust replies `re: [[{ __type: ':Entry', key: 'a', time: 1 }]]` for
both: its records' internal form. Js does the same for `@bareGet`, a call's reply passed on
(`BvObject.splat(BvObject.pack(…))`, src/codegen/javascript/expressions.js `genReBody`, wires
nothing).

Tests: both on js, erlang and rust, beside `__tests__/classes/instance_replies.test.js`.
