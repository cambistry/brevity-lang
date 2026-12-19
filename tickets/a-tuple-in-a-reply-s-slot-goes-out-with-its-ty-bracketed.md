---
created: 2026-12-19
---
# A tuple in a reply's slot goes out with its `ty` bracketed

Found reviewing `a-function-value-or-tuple-given-to-an-instance-s-anything-param` (2026-12-19).
js and erlang on `main` (e3078268); rust too on that branch (`main`'s rust: `['Tuple', 'Integer']`).

```brevity
Box2 = *{
  @two = (x Anything, k Integer) -> (x, k + 1)
}
@destr = {
  b = Box2()
  v, k = b.two((a: 1, b: "x"), 4)
  return v, k
}
```

Replies `re: [{ a: 1, b: 'x' }, 5], ty: [[{ a: 'Integer', b: 'Text' }], 'Integer']`. `ty` reduces
`[T]` to `T` everywhere (notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md): want
`ty: [{ a: 'Integer', b: 'Text' }, 'Integer']`.

## Want

- The slot's `ty` is the tuple's shape, unbracketed, on every target, with a runtime test; also
  the tuple returned straight from a handler beside another value.

## Blocked

Waits on `a-function-value-or-tuple-given-to-an-instance-s-anything-param` landing (Accepted, not
yet on `main`): rust's bracketed `ty` is that branch's (`main`'s rust gives `['Tuple', 'Integer']`),
and the source passes a tuple to an instance's `Anything` param, the path it changes on every
target. Nothing done yet; once it lands, branch from `main` and start from the source above.
