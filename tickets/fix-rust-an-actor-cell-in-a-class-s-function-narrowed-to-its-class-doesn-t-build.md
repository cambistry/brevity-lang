---
created: 2026-12-30
branch: t/fix-rust-an-actor-cell-in-a-class-s-function-narrowed-to-its-class-doesn-t-build
---
# Fix: rust: an `Actor` cell in a class's function, narrowed to its class, doesn't build

From the review of `a-held-actor-isn-t-asked-for-the-type-wanted` (2026-12-30): its fix holds a body's
wider-typed cell as an instance (`holdsInstance`), in a handler's body and a lambda; in a class's function,
rust doesn't build. On `main` (748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
@Base = (n Integer) -> *{
  @get = () -> { return n }
}
H = () -> *{
  @go = {
    c *Actor = @Base(7)
    b @Base = c
    return b.get()
  }
}
@narrowedClass = { return H().go() }
```

```
→ { id: '1', op: 'narrowedClass', fr: 'c' }
js, erlang  ← { id: '1', re: 7, ty: 'Integer', to: 'c' }                   (the branch; main js: ex)
rust        doesn't build: error[E0599]: no method named `bv_cells_save` found for mutable reference `&mut Actor`
```

Expect: rust builds it and replies 7.

Tests: a runtime test, every target, in `__tests__/types/held_actor_as.test.js`, beside `narrowedLocal`.

## Done

Commit 473d4f0b1 on `t/fix-rust-an-actor-cell-in-a-class-s-function-narrowed-to-its-class-doesn-t-build`.

- **Cause:** rust's program (src/codegen/rust/program.js) makes the file actor's cell store (`refs`, and `bv_cells_save`/`bv_cells_restore`) when the file is stateful or one of its own functions has a cell (`needsRefs`). A class's dispatch (`child_<c>_dispatch`, handlers.js `childOwnCells`) saves and restores its functions' own cells in that store, and `needsRefs` didn't read the classes' functions. Not the narrowing: any cell in a class's function fails in a file with no state (`k *Integer = 1; k <- 5` in `H.count`: the same three errors on `main`).
- **Fix:** `needsRefs` reads the classes' functions too.
- **Test:** `__tests__/types/held_actor_as.test.js`, a describe of its own: the file's first script holds state (`uc`), so `narrowedClass` there would have built. The new script has none: `narrowedClass` (the ticket's) and `cellClass`.

### Probed

| Case | js | erlang | rust (main) | rust (branch) | browser |
|---|---|---|---|---|---|
| ticket's `narrowedClass` | 7 | 7 | E0599 `bv_cells_save`, E0609 `refs` | 7 | (test) |
| `H.count`: `k *Integer = 1`, `k <- 5` | (test) | (test) | same errors | 5 | (test) |
| `held_actor_as`, 4 targets; rust `classes/` | 32, 888 passed, shuffled | | | | |
