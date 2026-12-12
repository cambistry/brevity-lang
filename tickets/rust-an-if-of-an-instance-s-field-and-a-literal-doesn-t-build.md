---
created: 2026-12-09
---
# Rust: an if of an instance's field and a literal doesn't build

Found reviewing `erlang-a-lambda-local-reading-an-instance-s-field-replies-null` (2026-12-09); on
`main` (edd1ede8) and that branch alike.

```brevity
Box = *(start Integer, @label: Text = "y") -> {
  @n *Integer = start
}
b = Box(1)
@inIfPlain = {
  return if (true) b.label else "z"
}
@inIf = {
  w = (c Boolean) -> if (c) b.label else "z"
  return w(true)
}
```

Rust doesn't build: `` `if` and `else` have incompatible types ``. The read's branch is a `Value`
(`{ let _r = …child_box_dispatch_at(…, "label", …); BvObject::pack(&_r).one() }`), the literal a
`&str`, inside `json!(if c { … } else { "z" })`. Js and erlang reply `"y"` for both on the branch
(erlang `null` for `@inIfPlain` on `main`).

Done when: both shapes reply `"y"` on every target, with a runtime test.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `an if of an instance's published param and a literal`
- `a lambda's if of an instance's published param and a literal`
