---
created: 2026-12-16
---
# Rust: a File read as Text in a lambda's body doesn't build

```brevity
use File

@lambda = {
  return List.map(["one.txt"], (n Text) -> {
    f = File("./#{n}")
    t Text = f
    return t
  })
}
```

js and erlang reply the file's text. Rust doesn't build: in the lambda, `t Text = f` binds
`asraw5_t: String = f` with `f` the `Value` the File's `$new` replied (`E0308`, expected `String`,
found `Value`). In a handler the same bind builds. `main` has it; found probing
`file-and-dir-take-an-absolute-path`.

## Work

- A File (or any actor) read `as Text` in a lambda's body reads it, as in a handler.
- Test: the shape above, runtime on every target.
