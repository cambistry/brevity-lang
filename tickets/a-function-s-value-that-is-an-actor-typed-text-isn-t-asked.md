---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-s-value-that-is-an-actor-typed-text-isn-t-asked
---
# A function's value that is an actor, typed Text, isn't asked

Follow-up of `an-actor-returned-by-a-function-and-bound-to-text-isn-t-asked`, from its review. On
`main` e3078268 and that branch.

```brevity
use File
open = (n Text) -> File("./#{n}")
rd = (n Text) : Text -> open(n)
@whole = { return rd("one.txt") }
```

`$new` goes out and is answered; no `$as` follows. js: `ex: error`; erlang and rust reply the
File's address as Text (`re: '\#<File:1>', ty: 'Text'`). A typed bind of the same call,
`t Text = open(…)`, is asked (that ticket, `src/as_check.js`: the call bound first, then asked);
a one-expression function's value isn't lowered there (it isn't an `ImplicitReturn` of its
type).

Want: a function's value typed as another kind than the actor it is, asked (`$as`), on every
target; a runtime test beside `services/file_from_a_function.fs.test.js`'s.

## Done

- `src/as_check.js`: a reply's field typed as another kind than the actor its call replies
  (`(n Text) : Text -> open(n)`, `return open(n)` under `: Text`, a named slot's) is lowered as
  the typed bind of the call is: the actor bound first, then asked through a typed bind of its
  name. One predicate, `asksActor`, now serves the bind and the field. A lambda written as one
  expression with a declared type (`f = (n Text) : Text -> open(n)`) whose value asks is
  rewritten to return it, as the lambdas beside it are, so its field is lowered too.
- `src/declared_returns.js`: one named value (`: (t: Text) -> (t: open(n))`) takes its slot's type,
  as several do. It took none, so nothing asked.
- In an `if`'s branch, a typed bind of a name holding an actor wasn't asked on js or rust (on
  `main` too, the parent's `t Text = open(…)` in a branch; erlang right):
  - js (src/codegen/javascript/statements.js): the body's asks for a name (child, instance here,
    address, remote) are one helper, `actorAskedAs`, which the branch's bind uses too; it asked
    only a child.
  - rust (src/codegen/rust/expressions.js `genRustBranchBind`): a name holding an address
    (`holdsAddress`) goes through the body's bind, as a child's does. E0308 before.
- Test, `services/file_from_a_function.fs.test.js`, a second describe: the ticket's one-expression
  function, a braced `return`, a guard's `return`, a named slot, a lambda's value, and the typed
  bind in a branch, each followed through `$new` and `$as` to the reply. Green on js, erlang and
  rust (the browser lacks `fs`); the js project green (389 suites).

### Probed

Scratch tests, then the test itself, on the branch and on `main` 165220cf9 (scratch worktree).

| shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `rd = (n Text) : Text -> open(n)` (the ticket's) | `ex: error` / the File's address as Text / the address | asked, `re: 'one'` |
| braced, `return open(n)` | js `ex: error`; erlang, rust not seen apart | asked |
| a guard's `if c { return open(n) }` | not seen apart | asked (from `:~rg:@0`) |
| a named slot, `: (t: Text) -> (t: open(n))` | not seen apart | asked, `re: { t: 'one' }` |
| a lambda, `f = (n Text) : Text -> open(n)` | not seen apart | asked |
| `t Text = open(…)` in a handler's `if` branch | `ex` / asked / E0308 | asked |
| `g = (n Text) : File -> open(n)`: its own type | not asked / not asked / no build (the branch shape in the script) | not asked, `re: 1` |
| a class's `rd` called by its handler | `$new` out / out / no build (the same) | `$new` out (not followed further) |

"Not seen apart": on `main` the test stops at its first step. The guard, named slot and lambda on
js and erlang, with only the reply field lowered: guard js `ex: error`; named and lambda the
File's address as Text, every target.

## Sent back from review (2026-12-20)

`(n Text) : Text -> open(n)` is asked `$as`, every target. Two faults:

1. **Regression, rust:** `@m = { return List.map([1], (i Integer) : Text -> mkOne()) }` built on main
   (replying the address) and now fails cargo (E0308, `let …: String = asraw28_v`), taking the
   file's every handler down. The lambda rewrite makes the typed bind of a class instance in a
   List lambda that `rust-a-class-instance-from-a-function-bound-to-text-in-a-list-map-lambda-doesn-t-build`
   (Accepted) fixes; with its `src` on top, `re: "one"`.
2. **No test of a class instance:** the only test is fs-only, so browser never runs the change.

1. Rebase onto that ticket once it lands.
2. A shared (non-fs) test: `List.map([1], (i Integer) : Text -> mkOne())`, `rd = () : Text -> mkOne()`,
   `rn = () : (t: Text) -> (t: mkOne())`.

### Answered (2026-12-22)

1. **Rebased onto `main`** (af01473c2), which holds
   `rust-a-class-instance-from-a-function-bound-to-text-in-a-list-map-lambda-doesn-t-build`: clean.
   `List.map([1], (i Integer) : Text -> mkOne())` builds on rust and replies `"one"`.
2. **A shared test** (`keywords/self_as.test.js`, beside the `mkOne` steps): `rd = () : Text ->
   mkOne()`, `rn = () : (t: Text) -> (t: mkOne())` and the `List.map` lambda, each asked:
   `"one"`, `{ t: "one" }`, `["one"]`. Green on js, erlang, rust and browser; the fs test on js,
   erlang and rust; the js project green (10006). Squashed to one commit.

#### Probed (2026-12-22)

Run on js, erlang and rust (a scratch test; `main` af01473c2 in a scratch worktree). `One` has
`as Text = () -> "one"`; `mkOne = () -> One()`.

| shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `rd = () : Text -> mkOne()` | error / error / `"one/1"` | `"one"` |
| `rn = () : (t: Text) -> (t: mkOne())` | the address, typed `:~One`, all | `{ t: "one" }` |
| `List.map([1], (i Integer) : Text -> mkOne())` | the address / the address, `:~One` / the same | `["one"]`, `List[Text]` |
| braced, `() : Text -> { return mkOne() }` | error / error / `"one/1"` | `"one"` |
| a class's function, `rk = () : Text -> mkOne()` | error / error / `"one/1"` | `"one"` |
| its own type, `own = () : One -> mkOne()`, `own().hi()` | 2, all | 2 |
