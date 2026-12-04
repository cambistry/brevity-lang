---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/9d96aa5114602d29a92754faae8d633659c8f3f4
---
# Fix: a lambda whose value is a call giving a typed value gives that value

Found building `the-board-model-places-cards-in-columns`. On every target, a `List.map` whose
lambda ends in a call of a function that gives a value of a type holds something else than the
value: a field read of an element is `undefined` (js), `null` (rust), an error (erlang).

```brevity
type Column(slug: Text, name: Text)
named = (spec Text) -> Column(slug: spec, name: "n")
@viaFn = {
  known List[Column] = List.map(["a", "b"]) (s) { named(s) }
  slugs List[Text] = List.map(known) (c) { c.slug }
  return slugs
}
```

`@viaFn` should reply `re: [['a', 'b']]`, `ty: ['List[Text]']`. With the construction written in
the lambda (`(s) { Column(slug: s, name: "n") }`) it does. Likely the call's reply (its wire
form, or its reply Object) kept as the element, as in
`a-call-given-as-a-construction-s-argument-gives-its-value`.

Want: the element is the call's value, on js, erlang and rust, with a test.
`kanban/bv/board.bv` writes its constructions inline until then.
