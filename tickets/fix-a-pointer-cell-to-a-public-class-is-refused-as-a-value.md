---
created: 2026-12-30
branch: t/fix-a-pointer-cell-to-a-public-class-is-refused-as-a-value
---
# Fix: a pointer cell to a public class (`p *@Box`) is refused as a value

Found working `a-held-actor-isn-t-asked-for-the-type-wanted` (noted in its Done, not filed), confirmed in its
review (2026-12-30). On `main` (748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held` alike, every
target.

Problem: the pass that lowers pointer writes (src/validate.js, its `classOf`) looks a public class up as
`Box`; the class is `Box__pub`, so a cell typed `*@Box` isn't taken for a pointer.

```brevity
@Box = (n Integer) -> *{
  @get = () -> { return n }
}
p *@Box = @Box(1)
@repoint! = {
  *p <- @Box(2)
  return p.get()
}
```

Compile error, js, erlang and rust: `'p' holds a value, not an actor, so it's written 'p <- …', not '*p <- …'`.

Expect: `*@Box` is a pointer as `*Box` is (notes/actor-pointers-2026-11-27.md): the repoint compiles and

```
→ { id: '1', op: 'repoint!', fr: 'c' }
← { id: '1', re: 2, ty: 'Integer', to: 'c' }
```

on every target. Which class a pointer holds is the front end's, by the class's name as declared.

Tests: a runtime test, every target, beside the pointer tests of a private class.

## Done

Commit c6a902402 on `t/fix-a-pointer-cell-to-a-public-class-is-refused-as-a-value`.

- **Cause:** src/validate.js `lowerPointerWrites`'s `classOf` read an instance's one name (`ownNames`) and looked it up among the actors by name. `*@Box` encodes `:Box`, and the class is `Box__pub` in that pass, so no class was found and the cell was taken for a value.
- **Fix:** `classOf` also keys public classes by their `selector`: an instance encoded without `~` (`:Box`) is the public class of that selector; a private one's (`:~Box`) is looked up by name as before. The encoding decides which, since `ownNames` gives `["Box"]` for both.
- **Test:** `__tests__/classes/pointer_cells.test.js`, beside the private-class pointers: `pub *@Pub = @Pub(1)`, `*pub <- @Pub(2)`, `pub.get()` → 2.

### Probed

| Case | js | erlang | rust | browser |
|---|---|---|---|---|
| ticket's `*p <- @Box(2)`, `p.get()` | 2 | 2 | 2 | (test) |
| private `q *Bin`, `*q <- Bin(3)`, `q.get()` (×10) | 30 | 30 | 30 | not probed |
| `pointer\|public_class\|classes/public`, 4 targets; front; js | 20498, 6048, 5137 passed, shuffled | | | |
