---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-rebound-actor-name-is-an-internal-error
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

## Done

On `t/a-rebound-actor-name-is-an-internal-error`.

- The rebind check (`bindName`, src/validate.js) types a name by its first bind; a construction's
  type wasn't found there (a call's reply shape, which a construction has none of), so the name
  had none. A construction's is its class's instance, the typer's (`value.ty`).
- A name bound to an actor and bound again to one takes the new one's class, as the ticket wants
  (notes/every-name-is-typed-2026-12-08.md); bound again to a value it keeps its type, and the bind
  is refused as any rebind of another type is.
- Tests, `operators/assignment.test.js`: rebound to the same class (`7`) and to another (`43`), every
  target; rebound to a value, refused ("… a rebind keeps the name's type, Counter").

### Probed

| Shape | `main` | branch |
|---|---|---|
| `c = Counter(3)`, then `c = Counter(4)` (ticket) | "internal: 'c' was bound with no type", all | `7`, js, erlang, rust |
| then `c = Other(4)`, another class | the same | `43`, all |
| then `c = 5` | the same internal error | "Cannot bind 'c' to a value that is Integer: a rebind keeps the name's type, Counter" |
| `a = 1`, then `a = "x"` | refused | refused, the same |
