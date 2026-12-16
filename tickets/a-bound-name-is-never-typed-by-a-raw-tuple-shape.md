---
created: 2026-12-16
---
# A bound name is never typed by a raw tuple shape

Design: `notes/a-tuple-shape-types-only-a-function-2026-12-16.md` (the user, 2026-12-16),
superseding "Shapes are types" in `tuple-is-a-form-2026-12-07.md`. Found reviewing
`overloads-are-tuples-a-the-paren-syntax`.

A tuple shape types a function, its args and its reply (`(a Integer, k: Integer) -> …`,
`: (Text, Integer)`), never a bound name. Today each of these compiles:

```brevity
sum = (o (Integer, Integer)) -> {
  a, b = o
  return a + b
}
o (Integer, Integer) = (n, n + 1)
c (Integer, k: Integer) | null = if (n > 0) (n, k: 1) else null
```

Wanted: each refused, a param, a local and a union member alike, positional or named. A tuple a
name holds takes a formal type:

```brevity
term Pair(Integer, Integer)
sum = (o Pair) -> { … }
```

Unchanged: an untyped bind of a tuple (`o = (n, a: "x")`, then `o.a`), which is how a function is
overloaded (`fn = (f, g)`); composite types (`Integer | Text`, `List[Text]`, `Text?`).

## Work

- A compile error where a raw shape is a param's, a local's or a union member's type, naming the
  rule and the `term` way.
- The tests that type a name by a shape, migrated to a `term` or to separate params: on `main`,
  `__tests__/core_types/tuple_parens.test.js` (`sum`, `named`, `@bound`, `@chosen`, `@read`'s
  `p`), `destructure/object_values`, `functions/return_object`, `core_types/object_arg_wire`,
  `functions/bang`, `functions/public`, `functions/body_arrow`, and in `types/`
  `reply_shapes.js`, `opre_type_encoding`, `lambda_param_inference`, `typing_pass`. Also the
  board (`kanban/bv`) and the docs (`LANGUAGE_OVERVIEW.md`, `LANGUAGE_FEATURES.md`) if they use
  it.
- Tests: each refused form a compile error, one source per case; the untyped bind and a `term`
  param still run.
- Clears `a-tuple-alone-in-a-call-s-parens-is-its-args`'s one collision (`sum((n, 2))`).
