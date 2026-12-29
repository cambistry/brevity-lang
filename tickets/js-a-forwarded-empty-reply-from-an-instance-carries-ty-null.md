---
created: 2026-12-28
---
# Fix: JS: a forwarded empty reply from an instance carries `ty: null`

Found probing `a-body-s-trailing-statement-as-its-value-is-decided-once`; the same on `main`.

Problem:

```brevity
Box = () -> *{
  @e = () -> ()
}
@cls = {
  b = Box()
  return b.e()
}
```

`cls`: JS replies `{ re: [], ty: null }`; Erlang and Rust `{ re: [] }`.

Expect: `()` goes out as `re: []` with no `ty`, on JS too
(notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md). A forwarded call's tag is the front end's
to decide (`slotTag`, notes/codegen-decides-nothing-2026-12-22.md): check what the forward's tag is
in the lowered tree, and whether JS reads one there or builds it from the reply.

## Fixed on `t/a-body-s-trailing-statement-as-its-value-is-decided-once` (2026-12-28)

The forward's tag was the front end's already (`forwardFields`, empty for `()`); JS's codegen wrote
`genTyBody`'s null, its "no tag", out as the literal `null`
(src/codegen/javascript/classes.js). Tested in `__tests__/functions/void_return.test.js`
(`boxLone`). It lands with that ticket.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). Landed with `a-body-s-trailing-statement-as-its-value-is-decided-once`: `cls` replies `re: []` with no `ty` on js, erlang and rust (`boxLone` in `__tests__/functions/void_return.test.js`).
