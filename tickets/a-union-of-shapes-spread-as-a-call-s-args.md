---
created: 2026-12-28
---
# A union of shapes should spread as a call's args

From `several-values-take-the-spread-and-the-pipe-spreads-a-tuple`.

Today: a held tuple whose type is a union of shapes (a conditional's tuples) spreads as a reply
(`return ...t`), but not as a call's args. `main` refuses it too.

```brevity
either = (c Boolean) -> ...if (c) (1, k: "a") else (2, k: "b")
show = (n Integer, k: Text) -> n
@go = (c Boolean) -> {
  ...t = either(c)
  return show(...t)          \ refused today; expect: places 1/2 and k
}
```

Expect: where every member gives the params what they take (each shape fits the same signature), the
spread places them as it runs; a member that doesn't fit is a compile error naming it.
