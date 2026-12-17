---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-file-read-as-text-in-a-lambda-doesn-t-build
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

## Done

A File read as Text in a lambda's body reads it (`$as`), as in a handler, on js, erlang and rust.
It wasn't only rust: js replied the File's address as Text there, and erlang did for a File the
lambda captured.

- **js:** a lambda's body (`genFunctionBodyCode`) binds a dependency's construction as a handler's
  does (`genDepConstructorAssign`), so the name is a local instance there and a typed bind of it
  asks it; the instances are scoped to the lambda.
- **rust, two generators:** a lambda written in place (`List.map`'s, `expressions.js`) and a bound
  lambda inlined at its call (`handleTypedAssign_FunctionCallExpr`). Each records a dependency's
  construction as a local instance, scoped to the lambda, and a typed bind of a name holding an
  address goes the body's way (`genRustBodyStatement`, `handleTypedAssign_LocalInstanceVar`), its
  `$as` sent from the function's scope. `isDepConstruction` (`types.js`) is the one test, the
  body's included.
- **erlang:** `holdsAddress` takes a name bound to a dependency's construction as an address
  wherever it's read, so a lambda that captured it asks it.
- **Test:** `services/file_read_in_lambda.fs.test.js`, every target: the bind in a handler, in a
  lambda written in place, in one bound to a name and called, and of a File the lambda captured;
  each `$new`, `$as` and reply.

### Probed

js / erlang / rust, `main` at 9ee8c030 beside the branch; the host played by the probe (`$new`
answered with an address, `$as` with `"one"`).

| Shape | main | branch |
|---|---|---|
| lambda in `List.map`, makes the File | js the address; erlang `one`; rust no build | `one` on all three |
| lambda bound to a name, called | js the address; erlang `one`; rust no build | `one` |
| lambda capturing the handler's File | js `one`; erlang the address; rust no build | `one` |
| a file function's body (no lambda) | `one` | `one` |
| a lambda in a class's function | js the address; erlang `one`; rust no build | `one` |
| `return f as Text` in the lambda | js the address; erlang `one`; rust no build | `one` |
| in a deferred handler `() -->` | js the address; erlang `one`; rust no build | `one` |

Not probed: the browser project apart (it lacks `fs`: the test is `*.fs`).
