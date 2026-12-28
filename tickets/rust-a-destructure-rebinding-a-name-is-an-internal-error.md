---
created: 2026-12-28
---
# rust: a destructure rebinding a name is an internal error

From `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag` (2026-12-28),
on `main` too.

```brevity
g = () -> { return 3, 4 }
@f = {
  b, c = 1, 2
  b, e = g()
  return b + c + e
}
```

js and erlang compile it; rust throws "internal: a value reached rust codegen with no type". It
goes unseen: `__tests__/operators/assignment.test.js` holds it in a `compileSource` case ("a rebind
keeps the name's type … fine"), compiled on one target.

Tests: a runtime case of it in `operators/assignment.test.js`, on every target.
