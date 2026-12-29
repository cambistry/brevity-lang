---
created: 2026-12-29
---
# Fix: rust tags a body's last value of Anything holding a term by its fields

Found readying `retire-the-reply-shape-matrix-for-targeted-tests` (2026-12-29), in its rendering
case "a body's last value". The same on `main` (5af0c8b46).

Problem: a tail value of `Anything` that holds a term goes with its fields' tag on rust, not the
term's. Replied by `return`, it's right.

```brevity
term P(k: Integer)
@tailAnything = {
  a Anything = P(k: 1)
  a
}
@replyAnything = {
  a Anything = P(k: 1)
  return a
}
```

| | js | rust |
|---|---|---|
| `tailAnything` | `re: { k: 1 }, ty: ':P'` | `re: { k: 1 }, ty: { k: 'Integer' }` |
| `replyAnything` | `re: { k: 1 }, ty: ':P'` | `re: { k: 1 }, ty: ':P'` |

The tree tags the tail `{ kind: 'value', members: [[':P', ':P']] }`, as the reply's field.

Expect: `ty: ':P'` on every target. The runtime case is
`retire-the-reply-shape-matrix-for-targeted-tests`'s `__tests__/types/reply_rendering.test.js`.

## Closed (2026-12-29)

Merged into `rust-fails-two-of-the-reply-shape-tests`.
