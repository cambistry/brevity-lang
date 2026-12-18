---
created: 2026-12-17
---
# js: a remote class made in a lambda errors

Found reviewing `rust-a-file-read-as-text-in-a-lambda-doesn-t-build` (2026-12-17); the same on
`main` (99522e26).

```brevity
use Store = "./store" as *(name Text) -> {
  get () -> (Text)
}
@go = {
  return List.map(["x"], (n Text) -> {
    s = Store(name: n)
    return 1
  })
}
```

js replies `ex: { go: 'error' }` before anything goes out (no `$new`); erlang and rust send
`$new` to `./store` and go on. The same construction in a handler works on js, and a `File("./…")`
(one positional arg) works in a lambda: the construction of a remote class with a named param, in
a lambda, is what fails. With `r Text = s.get()` or `t Text = s` after it, the same error.

## Want

- The construction, a call on it and a typed bind of it (`t Text = s`) work in a lambda on js as
  in a handler, and as erlang and rust do.
- A runtime test on every target: a lambda written in place and one bound to a name.
