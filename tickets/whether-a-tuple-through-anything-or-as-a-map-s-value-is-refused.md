---
created: 2026-12-28
---
# Decide: whether a tuple through `Anything`, or as a Map's value, should be refused

From the review of `a-tuple-is-refused-as-a-slot-s-value`.

Today: notes/tuples-don-t-nest-2026-12-24.md refuses a tuple as a slot's value; it doesn't settle
these two, both accepted (js and erlang, 2026-12-28):

```brevity
two = () -> { return 1, 2, k: "a" }
@any = {
  ...t = two()
  x Anything = t
  return 1, x             \ re: [1, [1, 2, {k: 'a'}]]
}
@map = { return { "a" => (1, 2) } }   \ re: ['a', [1, 2]], ty: ['%t', 'Map', ['Text', ['Integer', 'Integer']]]
```

Expect: not decided.

## To decide

- **`Anything`:** the slot's type doesn't show the tuple, so refusing it there means refusing the
  bind: a bind of one value takes no tuple, `Anything` included. An `Anything` param given a tuple
  whole (`f(t)`) spreads it, so isn't the same question.
- **A Map's value:** today a List refuses a tuple written as an element ("a List's element is one
  value"). The leaning: a Map's value should be refused the same.
