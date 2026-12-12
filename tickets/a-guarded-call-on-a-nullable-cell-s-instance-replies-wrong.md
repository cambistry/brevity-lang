---
created: 2026-12-09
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
