---
created: 2026-12-30
branch: t/fix-a-write-from-outside-an-actor-to-one-of-its-private-cells-compiles-and-is-lost
---
# Fix: a write from outside an actor to one of its private cells compiles and is lost

From the review of `a-set-on-a-held-actor-or-an-outer-cell-is-lost` (2026-12-30): the second half of its
Expect 2, not built. The same on `main` (748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held`.

Problem: `v` is private to `Box`, and the file writes it.

```brevity
Box = (s Integer) -> *{
  v *Integer = s
  @v = { return v }
}
x = Box(0)
@out! = {
  x.v <- 5
  return x.v()
}
```

```
→ { id: '1', op: 'out!', fr: 'c' }
js      ← { id: '1', re: 0, ty: 'Integer', to: 'c' }     the write dropped
erlang  ← { id: '1', ex: { 'out!': 'error' }, to: 'c' }
rust    ← { id: '1', re: 0, ty: 'Integer', to: 'c' }     the write dropped
```

A public cell (`@w *Integer`, `p.w <- 5`) is right on every target.

Expect: code outside an actor writes only its public `@` cells; `x.v <- 5` is a compile error where it is
written, naming the cell as private to `Box`.

Tests: a `front` test of the refusal; the public cell's write stays a runtime test, every target.

## Done

Commit 2dc144898 on `t/fix-a-write-from-outside-an-actor-to-one-of-its-private-cells-compiles-and-is-lost`.

- **Fix:** `checkFieldSet` (src/validate.js) refuses `x.f <- …` when `x`'s local class declares `f` bare, its own or inherited (`resolveSuperclassChain`), and has no `@f`: "'x.v' is private to 'Box', so it can't be written from outside it (a cell written from outside is public: '@v')". A private cell is refused from any actor but its own, another instance of its class included, as the ticket says.
- **Found on the way:** `fieldSetType` found a cell only by its bare name, so a wrong-typed write to a public cell (`b.n <- "x"`, `@n *Integer`) passed. It takes `@f` now.
- **Tests:**
  - `front/classes/private_cell_writes.front.test.js`: a private cell is refused, a base's private cell is refused, and a public cell's write compiles.
  - `wrong_type_given` and `one_value_places` wrote a private cell from outside. Their cells are public (`@n`), their messages unchanged, and the first checks the public cell's type.
  - The public write's runtime test stays as it was (`operators/set.test.js`, `c.val <- 77`).

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `x.v <- 5`, private, on the branch | refused as it compiles (the front end) | same | same |
| `x.w <- 6` then read, public, on the branch | 6 | 6 | 6 |
| on main | not probed: the ticket's replies | | |
| tests: front; js | 6051; 5136 passed, shuffled | | |
