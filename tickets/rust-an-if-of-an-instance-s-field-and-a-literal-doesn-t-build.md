---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-an-if-of-an-instance-s-field-and-a-literal-doesn-t-build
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

## Done

On `t/rust-an-if-of-an-instance-s-field-and-a-literal-doesn-t-build`.

- Rust makes each branch of a Text `if` a `String`, converting one whose code is a Value
  (`isValueCode`, src/codegen/rust/types.js). An instance's field read is a block taking the
  reply's one value (`{ let _r = …; BvObject::pack(&_r).one() }`), which it didn't count: the
  branch stayed a Value beside the literal's `String`. That block is a Value (`isPackedOne`).
- Tests, `classes/instance_replies.test.js`, "in an if beside a literal": the published param on
  either side, named, in a lambda; the cell beside an Integer literal. Every target.

### Probed

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `return if (c) b.label else "z"`, `c` true and false (ticket) | `"y"`, `"z"` / the same / doesn't build | `"y"`, `"z"` |
| `w = (c Boolean) -> if (c) b.label else "z"`, `w(true)` (ticket) | `"y"` / `"y"` / doesn't build | `"y"` |
| `return l: if (true) b.label else "z"` | `{ l: "y" }` / the same / doesn't build | `{ l: "y" }` |
| `return if (true) b.n else 0`, the cell | `1` / `1` / doesn't build | `1` |

The matrix rows pass (`types/reply_shapes`, rust). Not probed: a Boolean field beside a literal
(the same conversion, `bool`).
