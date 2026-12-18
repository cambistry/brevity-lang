---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-guarded-call-on-a-nullable-cell-s-instance-replies-wrong
---
# A guarded call on a nullable cell's instance replies wrong

Found reviewing `one-lookup-for-a-receiver-s-class` (2026-12-09), on its branch (8511f09d). On
`main` (8f20e393) each shape is an internal error (js, erlang: "a reply's value reached … codegen
with no type") or doesn't build (rust).

```brevity
Counter = *(n Integer) -> {
  @get = () -> { return n }
}
cur *Counter | null = null
@setCur! = {
  *cur <- Counter(8)
  return 1
}
@cellDirect = {
  if (cur == null) { return 0 }
  return cur.get()
}
@localBound = {
  c = cur
  if (c == null) { return 0 }
  return c.get()
}
```

After `setCur!`:

| Shape | js | erlang | rust |
|---|---|---|---|
| `cellDirect` | `8`, `ty: 'Integer'` | `null` | `[8]` (the one-slot tuple not collapsed) |
| `localBound` | `8`, no `ty` | `8`, no `ty` | `8`, `ty: 'Integer'` |

The same guard on a param (`(c Counter | null)`), or on a local typed `c Counter | null = cur`,
replies `8` tagged on every target.

Done when: both shapes reply `re: 8, ty: 'Integer'` on every target (and `0` before the set), with
a runtime test.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `program: a guarded call on a nullable cell's instance, before the set`
- `program: a guarded call on a nullable cell's instance, after the set`
- `program: a guarded call on a local bound from a nullable cell, before the set`
- `program: a guarded call on a local bound from a nullable cell, after the set`

## Done

On `t/a-guarded-call-on-a-nullable-cell-s-instance-replies-wrong`.

- On `main` (2bfac507) erlang and js reply both shapes right; rust's `cellDirect` replied `[8]`.
- Rust: a reply's field that is a call on an instance of ours is hoisted (`_fncall_N`,
  src/codegen/rust/handlers.js), and its value was the instance's reply whole; it's the reply's one
  value (`BvObject::pack(…).one()`, by `instancePackedReplies`), as a send operand's is. The same
  nested a named field's value, a call with an arg's, and one of several values' (`[[8], 3]`).
- js: a reply's named field that is a send (`v: cur.get()`) went unawaited (`{ v: {} }`); it
  replies with what the actor answers, as a positional field does (`genReplyField`).
- Test on every target, `classes/pointer_cells.test.js`: the two shapes before and after the set
  (`0`, then `8`), a named field (`{ v: 8 }`), a call with an arg (`10`), two values (`[8, 7]`).

### Probed

| Shape (after the set) | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `cellDirect` (ticket) | `8` / `8` / `[8]` | `8`, all |
| `localBound` (ticket) | `8`, all | `8`, all |
| before the set, both | `0`, all | `0`, all |
| `return v: cur.get()` | not run / not run / `{ v: [8] }` | `{ v: 8 }`, all (js was `{ v: {} }` before its fix here) |
| `return cur.plus(2)` | not run / not run / `[10]` | `10`, all |
| `return cur.get(), always.get()` | not run / not run / `[[8], 3]` | `[8, 3]`, all |
| a non-nullable cell's, `always.get()` | `3` (rust) | `3`, all |
