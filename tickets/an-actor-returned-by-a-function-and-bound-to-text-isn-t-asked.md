---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-actor-returned-by-a-function-and-bound-to-text-isn-t-asked
---
# An actor returned by a function and bound to Text isn't asked

Found reviewing `rust-a-file-read-as-text-in-a-lambda-doesn-t-build` (2026-12-17); the same on
`main` (99522e26).

```brevity
use File
@go = {
  mk = (n Text) -> File("./#{n}")
  f = mk("one.txt")
  t Text = f
  return t
}
```

`$new` goes out and is answered, but no `$as` follows: js and erlang reply the File's address as
Text (`re: '#<File:1>', ty: 'Text'`); rust doesn't build (`E0308`, mismatched types). A File made
in place (`f = File(…)`) and bound the same way is asked, on all three (that ticket).

## Want

- A typed bind of an actor a function returned asks it (`$as`), as one made in place: in a
  handler, a lambda and a class's function.
- A runtime test on every target.

## Done

A name is taken for an actor's by its type, not only by the construction that bound it: a value
typed as a dependency's instance (`File`, `./store`: `ast.dependencyTypes`, the dependencies'
paths, src/public_classes.js) holds its address, and a typed bind of it asks it (`$as`).

- `src/as_check.js`: a name whose value's type is an instance's (a class's here, or a
  dependency's) is an actor's, so `t Text = f` lowers as for `f = File(…)`.
- js (`src/codegen/javascript/statements.js` `heldActorTyped`): a typed bind of such a local
  sends `$as` to it.
- erlang: `holdsAddress` takes a dependency's type; the run-time test before `$as`
  (`bv_holds_actor_`, src/codegen/erlang/preambles.js) counts an actor held remotely
  (`{bv_dyn, Address, Tag}`, how a reply typed `File` is held), a function value excepted.
- rust: `holdsAddress` takes a dependency's type.
- Test: `__tests__/services/file_from_a_function.fs.test.js` (js, erlang, rust; the browser has
  no `fs`): a File a handler's local function, the file's function, and a class's own function
  return, bound to Text in a handler, a lambda and a class's function.

Filed: `erlang-and-rust-a-local-function-named-as-a-class-s-function-calls-the-class-s`
(Exterminate; met writing the test: a handler's local `mk` beside a class's `mk` is called as the
class's, on `main` too); `a-remote-class-returned-by-a-function-bound-typed-is-asked` (top of To
Do: its test waits on `js-a-remote-class-made-in-a-lambda-errors`).

### Probed

`main` (a8904869) beside the branch, run on js, erlang and rust.

| Shape | `main` | branch |
|---|---|---|
| handler: `mk = (n) -> File(…)`, `f = mk(…)`, `t Text = f` | js, erlang reply the address as Text; rust no build | `$as: Text`, `one`, all three |
| handler: the file's `open`, `f = open(…)`, `t Text = f` | the same | `$as`, all three |
| lambda (`List.map`): `f = open(n)`, `t Text = f` | the same | `$as`, all three |
| a class's function: `f = make(n)`, `t Text = f`, called on the instance | the same | `$as`, all three |
| a remote class: `mk = (m) -> Store(name: m)`, `s = mk(n)`, `t Text = s` | js error (capture); erlang replies the address as Text; rust no build | erlang, rust `$as: Text`; js error, the capture `js-a-remote-class-made-in-a-lambda-errors` fixes |
| `f = File(…)` in place, then `t Text = f` (handler, lambda, bound, captured) | `$as`, all three | the same (`file_read_in_lambda.fs.test.js`) |

Not probed: a File returned by a function and bound typed to a term (`p P = f`); one held in a
cell (`c *File = mk(…)`).

## Sent back from review (2026-12-18)

The ticket's shapes are asked, on every target. The branch also takes an instance of a class here
as an actor's (`isInstance` in `heldActorTyped`, src/codegen/javascript/statements.js), untested,
and on js that case now hangs:

```brevity
One = *() -->
  as Text = () -> "one"
end One
mkOne = () -> One()
@local = {
  o = mkOne()
  t Text = o
  return t
}
```

| Shape | `main` | branch |
|---|---|---|
| `o = mkOne()`, `t Text = o` (a class here) | js `ex: "as Text: got a tuple"`; erlang `"one"` | js sends `$as` to `to: {}` and never replies; erlang `"one"` |
| `t Text = open("one.txt")` (the call bound, no name between) | js `ex: "as Text: got File"`; erlang the address as Text | the same |
| `rd = (n Text) : Text -> open(n)` (the File as a function's whole value) | the address as Text, js and erlang | the same |
| `rd = (f File) -> { t Text = f … }` | the address as Text | `$as`, `"one"` |

Before readying again:

1. A class here returned by a function and bound typed is asked: js sends `$as` to the instance,
   not to `{}`. A runtime test on every target, in a handler, a lambda and a class's function.
2. A call replying an actor, bound typed with no name between (`t Text = open(…)`), and one as a
   function's whole value typed `Text`: fixed here, or filed (top of To Do) and named.
3. The `(f File)` param case, which the branch fixed: a test.

### Answered (2026-12-18)

Rebased onto `main` e3078268.

1. **A class here, returned by a function and bound typed, is asked.** js asked it with `#send`,
   as an address, so `$as` went to `{}`: it's held in this process, so it's asked as one made in
   place is (`#childSend`, src/codegen/javascript/statements.js). Rust asked it in a body but not
   in an inlined lambda (`let t: String = o`, no build): the inlined bind asks it as a body does
   (src/codegen/rust/statements.js). Tests, `keywords/self_as.test.js`: in a handler, a lambda, a
   class's function and bound straight from the call; every target.
2. **The call bound typed, no name between (`t Text = open(…)`),** is fixed: the call is bound
   first, then asked as a name holding it is (src/as_check.js). Tests in
   `services/file_from_a_function.fs.test.js`, in a handler and a lambda. **A File as a
   function's whole value typed Text** is filed: `a-function-s-value-that-is-an-actor-typed-text-isn-t-asked`
   (top of To Do).
3. **The `(f File)` param case** has a test (`file_from_a_function.fs.test.js`, `asText`).

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `o = mkOne()`, `t Text = o` (a class here) | `ex: as Text: got a tuple` / `"one"` / `"one"` | `"one"` |
| the same in a lambda | the same | `"one"` |
| the same in a class's function | the same | `"one"` |
| `t Text = mkOne()` | the same | `"one"` |
| `t Text = open("one.txt")`, handler and lambda | `ex: as Text: got File` / the address / the address | `$as`, `"one"` |
| `asText = (f File) -> { t Text = f … }` | the address as Text | `$as`, `"one"` |
| `rd = (n Text) : Text -> open(n)` | `ex: error` / the address / the address | the same: filed |

## Sent back from review (2026-12-18)

Reviewed at b8ffe1b3, on `main` e3078268. The ticket's shapes and the last send-back's are right;
`rd = (o One) -> { t Text = o … }` is fixed too (`"one"` on js, where `main` gave the address).

`heldActorTyped` (src/codegen/javascript/statements.js) asks any typed bind of a name holding an
actor, whatever the bind's type: its own class and `Anything` included. The in-place path doesn't.

```brevity
One = *() -->
  as Text = () -> "one"
  @hi = { return 2 }
end One
mkOne = () -> One()
@s = {
  o = mkOne()
  p One = o
  return p.hi()
}
```

| Shape | `main` | branch |
|---|---|---|
| `p One = o`, then `p.hi()` | js `2`; erlang `ex: error` | js, erlang `ex: error` |
| `p One = o`, then `t Text = p` | js `"one"`; erlang error | js, erlang error |
| `p Anything = o` | js `1`; erlang error | js, erlang error |
| `f = open("a")`, then `g File = f` | no `$as` | js, erlang send `$as: 'File'` to `File:1` (rust compiles the same send) |
| `f = open("a")`, then `g Anything = f` | no `$as` | js sends `$as: 'Anything'` |

The File host (`opre/file.mjs`, `case '$as'`) answers every `$as` with the file's text, so
`g File = f` would bind the text, not the File.

### Before readying again

1. A typed bind to the held actor's own type, or to `Anything`, isn't asked: `p One = o` and
   `g File = f` bind the actor itself; `p.hi()` replies `2`. Runtime test on every target, a
   class here and a File, in a handler and a lambda.
2. erlang: a class's instance from a function, bound typed as its own class, errors on `main`
   too. Fixed here, or filed (Exterminate) and named.

### Answered (2026-12-18, the second send-back)

1. **A typed bind to the held actor's own type, or to `Anything`, isn't asked:** it binds the actor
   as it is (src/as_check.js: such a bind is a plain bind of the name, its binding kept). `p One =
   o`, then `p.hi()`, is `2`; `t Text = p` after it asks once (`"one"`); `g File = f` binds the File,
   and `t Text = g` asks it once. Tests: `keywords/self_as.test.js` (a class here: its own class, in
   a handler and a lambda; `Anything`), `services/file_from_a_function.fs.test.js` (a File, in a
   handler and a lambda); every target.
2. **Erlang, an instance from a function bound to its own class:** fixed by the same change (it
   erred on `main` too): `2`.

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `p One = o`, `p.hi()` | `2` / error / `2` | `2` |
| `p One = o`, `t Text = p` | `"one"` / error / `"one"` | `"one"` |
| `p Anything = o` | `1` / error / `1` | `1` |
| the same in a lambda | `2` / error / `2` | `2` |
| `g File = f`, `t Text = g` | one `$as`, at `t` | one `$as: Text`, at `t`; no `$as: File` |
