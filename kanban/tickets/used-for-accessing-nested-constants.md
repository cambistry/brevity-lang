---
created: 2026-11-14
---
# `::` should reach a constant nested more than one level

Today: one level works: from A's family, `A::k` reads a constant in A's class block. Two levels don't. With a class `B` declared in A's class block:

```brevity
A = (s Integer) *{
  @f = { x Integer = A::B::k; return x }
} ^ {
  B = (t Integer) *{} ^ { k = 3 }
}
```

→ "'A::B::k' is a type, not a value", from A's family as well as from outside. `A::B.k` (a public `@k` in B's block) fails to parse ("Unexpected '.'").

The error comes from `src/singleton_classes.js:813`/`:814`, the fallback once the chain isn't a protected member.

## Decision (2026-11-30)

Protected follows inheritance (`notes/private-names-lexical-2026-11-16.md`): a protected name
reaches its class and its subclasses, nothing else.

- `A::B` reads from A's family: `B` is a protected member of A's class block.
- `A::B::k` doesn't: `k` is protected in B's block, internal to B, and A isn't B's family. It's
  the same kind of compile error one level gives from outside A, from A's family too.
- `A::B.k` reads B's public `@k`, from A's family. Today it fails to parse ("Unexpected '.'").
  On a protected `k` it's a compile error: `.` reaches public members only.

Done when, on js, rust and erlang, `A::B.k` reads a public `@k`, and `A::B::k` and `A::B.k` on a
protected `k` are compile errors, each with a test.
