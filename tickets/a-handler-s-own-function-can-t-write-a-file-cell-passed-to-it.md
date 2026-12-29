---
created: 2026-12-17
---
# Fix: a handler's own function can't write a file cell passed to it

Problem: a function declared inside a handler, given a file-level cell with `*name`, fails at run time on the js runner. The same function declared at file level works today, and so does one inside the handler given a cell declared in the handler (`param_capabilities.test.js`, `ref.test.js`).

```brevity
count *Integer = 0

@bump! = () -> {
  inc! = (target *Integer) -> { target <- target + 1 }
  inc!(*count)
}
```

`{ id: "1", op: "bump!" }` replies `{ ex: { "bump!": "error" } }`, and `count` stays 0.

Expect: `count` is 1, and the reply is `#<:>`.

Found while rewriting `docs/VALUES_AND_ACTORS.md`; the old example there (and in `LANGUAGE_OVERVIEW.md`) had this form. Checked on js only.
