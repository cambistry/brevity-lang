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

## Sent back from review (2026-12-18)

The user: a rebind cannot change type, universally (notes/every-name-is-typed-2026-12-08.md: "A
rebind keeps its name's type; a value of another type needs a new name"). The branch (71274faa)
lets an actor name change class, a typed one too:

```brevity
@rebindOther = {
  c = Counter(3)
  v1 = c.get()
  c = Other(4)
  return v1 + c.get()
}
@typed = {
  c Counter = Counter(3)
  c = Other(4)
  return c.get()
}
```

| Shape | `main` (2bfac507) | branch |
|---|---|---|
| `c = Counter(3)`, then `c = Counter(4)` | "internal: 'c' was bound with no type" | `7`, js, erlang, rust: keep |
| then `c = Other(4)` | the same internal error | `43`: wrong |
| `c Counter = Counter(3)`, then `c = Other(4)` | the same internal error | `40`: wrong |

Before readying again:
1. A rebind of an actor name to another class is refused, typed or not, in the words a value's
   rebind gets ("a rebind keeps the name's type, Counter. Bind a new name").
2. The same-class rebind still replies `7` on every target.
3. The test's `@rebindOther` becomes a compile-error case, with the typed form beside it.
4. The check for every other kind is `a-rebind-of-another-type-is-refused-everywhere` (To Do);
   this ticket needs only the actor case.

### Answered (2026-12-18)

1. A rebind of an actor name to another class is refused, typed or not: "Cannot bind 'c' to a
   value that is Other: a rebind keeps the name's type, Counter. Bind a new name"
   (src/validate.js `bindName`: two instances' types must be the same class).
2. The same-class rebind replies `7`, untyped; typed (`c Counter = Counter(3)`, `c = Counter(4)`)
   it replies `4`. Every target.
3. Tests, `operators/assignment.test.js`: `@rebindOther` is a compile-error case, the typed form
   beside it; `@rebindTyped` a runtime case.
4. Every other kind's check stays `a-rebind-of-another-type-is-refused-everywhere`.

| Shape | `main` (2bfac507) | branch, js / erlang / rust |
|---|---|---|
| `c = Counter(3)`, then `c = Counter(4)` | internal error | `7` |
| `c Counter = Counter(3)`, then `c = Counter(4)` | internal error | `4` |
| `c = Counter(3)`, then `c = Other(4)` | internal error | refused, "a rebind keeps the name's type, Counter" |
| `c Counter = Counter(3)`, then `c = Other(4)` | internal error | refused, the same |
| `c = Counter(3)`, then `c = 5` | internal error | refused, the same |

## Sent back from review (2026-12-18)

Reviewed at 1a158365, on `main` e3078268. The same-class rebind and the refusals of another class
are right on js, erlang and rust: in a lambda, a private function, a class's function, after a
factory call; `(c Counter)` then `c = Other(4)` refused (`main` compiled it); `c = Sub(4, 5)` then
`c = Counter(3)` refused.

**Regression: a rebind to a subclass's instance is refused.** The check asks for the same class,
but a subclass's instance is a value of its parent's type: `c Counter = Sub(4, 5)` is accepted as
a first bind, so a rebind to one keeps the name's type.

```brevity
Counter = *(n Integer) -> {
  @get = () -> { return n }
}
Sub = Counter ^ *(n Integer, k Integer) -> {
  super(n)
  @k = () -> { return k }
}
@f = {
  c Counter = Counter(3)
  c = Sub(4, 5)
  return c.get()
}
```

| Shape | `main` | branch |
|---|---|---|
| `c Counter = Counter(3)`, then `c = Sub(4, 5)` | `4`, js and erlang | refused: "Cannot bind 'c' to a value that is Sub: … Counter" |
| `c = Counter(3)`, then `c = Sub(4, 5)` | internal error | refused, the same |
| `c = Sub(4, 5)`, then `c = Counter(3)` | internal error | refused: right |

Left to `a-rebind-of-another-type-is-refused-everywhere` (noted there): a file-level actor rebind,
still the internal error; `c = 5`, then `c = Counter(3)`, which compiles. `bindName` is changed by
`a-split-declaration-skips-its-type-and-order-checks` too: the second to land merges with the other.

### Before readying again

1. A rebind to an instance of the name's class or of a subclass of it is accepted, typed and
   untyped: `c Counter = Counter(3)`, then `c = Sub(4, 5)`, replies `4`. Runtime test on every target.
2. A rebind to a parent class or an unrelated one stays refused: a compile-error test for
   `c = Sub(4, 5)`, then `c = Counter(3)`, beside the `Other` cases.

### Answered (2026-12-18, the second send-back)

1. **A rebind to an instance of the name's class or of a subclass of it is accepted:** the check
   asks whether the new instance is a value of the name's type (`assignable`, src/validate.js
   `bindName`), as a first bind does. `c Counter = Counter(3)`, then `c = Sub(4, 5)`, is `4`;
   untyped, `c = Counter(3)`, then `c = Sub(6, 5)`, is `6`; every target.
2. **A parent class or an unrelated one stays refused:** `c = Sub(4, 5)`, then `c = Counter(3)`,
   "Cannot bind 'c' to a value that is Counter: a rebind keeps the name's type, Sub"; the `Other`
   cases as before. Tests in `operators/assignment.test.js`.

| Shape | `main` | branch js / erlang / rust |
|---|---|---|
| `c Counter = Counter(3)`, then `c = Sub(4, 5)` | `4`, js and erlang | `4` |
| `c = Counter(3)`, then `c = Sub(6, 5)` | internal error | `6` |
| `c = Sub(4, 5)`, then `c = Counter(3)` | internal error | refused |
| `c = Counter(3)`, then `c = Other(4)` | internal error | refused |
