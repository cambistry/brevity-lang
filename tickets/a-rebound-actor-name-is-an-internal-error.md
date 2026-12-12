---
created: 2026-12-09
---
# A rebound actor name is an internal error

Found reviewing `one-lookup-for-a-receiver-s-class` (2026-12-09); on `main` (8f20e393) and that
branch (8511f09d) alike, every target.

```brevity
Counter = *(n Integer) -> {
  @get = () -> { return n }
}
@rebind = {
  c = Counter(3)
  v1 = c.get()
  c = Counter(4)
  return v1 + c.get()
}
```

Compiling it fails: "internal: 'c' was bound with no type". An actor bind's static type is its
class (notes/every-name-is-typed-2026-12-08.md, settled 2026-12-09); a name bound again to
another construction is of that one's class, as any rebound local takes its new value's type.

Done when: `@rebind` replies `7` on every target, with a runtime test; also rebound to an instance
of another class.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a rebound actor name`
