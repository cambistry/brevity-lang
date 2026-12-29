---
created: 2026-12-28
---
# Fix: Rust: a destructure rebinding a name is an internal error

From `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag` (2026-12-28),
on `main` too.

Problem:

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

Expect: rust compiles it, as js and erlang do.

Tests: a runtime case of it in `operators/assignment.test.js`, on every target.

## Rechecked (2026-12-29, `main` 22b94877c)

`main` the same: js and erlang compile it, rust throws. The one bug of its group that is rust's alone, so
it follows the front end's tickets.
