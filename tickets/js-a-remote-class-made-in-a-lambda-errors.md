---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-a-remote-class-made-in-a-lambda-errors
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

## Done

- js: a lambda captured the remote class's name as a local (`this.#_cap__lambda_0_Store = Store`,
  no such JS name: a `ReferenceError` before the `$new`). A dependency is reached as it is, as a
  call on one already was: `collectFreeVars` (src/codegen/javascript/expressions.js) leaves
  every dependency name out of a lambda's captures.
- Tests: `__tests__/classes/remote_class_in_lambda.test.js`, every target: a lambda in place and
  one bound to a name, each making the class and calling it; a typed bind (`t Text = s`, which
  asks `$as: Text`) and the made actor as the lambda's value.

### Probed

Run on js, erlang and rust, `main` (a8904869) beside the branch.

| Shape | `main` | branch |
|---|---|---|
| in a `List.map` lambda: made, `s.get()` | js `ex: error`; erlang, rust work | works, all three |
| in a lambda bound to a name: made, `s.get()` | js `ex: error`; erlang, rust work | works, all three |
| in a lambda: `t Text = s` | js `ex: error`; erlang, rust send `$as: Text` | sends `$as: Text`, all three |
| a lambda whose value is `Store(name: m)` | js `ex: error`; erlang, rust `#<./store:1>`, `./store` | `#<./store:1>`, `./store`, all three |
| in a handler: made, `t Text = s` | `$as: Text`, all three | the same |
| a lambda replying the class bare (`() -> Store`) | js `#<./store>` | the same |

Not probed: a lambda in a class's function making a remote class.
